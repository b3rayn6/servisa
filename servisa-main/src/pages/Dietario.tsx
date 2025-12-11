import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Calendar as CalendarIcon, Clock, ChevronLeft, ChevronRight, Plus, User, CheckCircle, XCircle, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Database } from "@/integrations/supabase/types";

type UserRole = Database["public"]["Enums"]["app_role"];

interface Evento {
  id: string;
  fecha: string;
  tipo: "ticket" | "venta" | "mantenimiento" | "ausencia" | "fichaje";
  titulo: string;
  descripcion?: string;
  tecnico_id?: string;
  tecnico_nombre?: string;
  estado?: "pendiente" | "aprobado" | "rechazado";
  ausencia_id?: string;
  horas?: string;
}

const Dietario = () => {
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [loading, setLoading] = useState(true);
  const [fechaActual, setFechaActual] = useState(new Date());
  const [vistaActual, setVistaActual] = useState<"mes" | "semana" | "dia" | "año">("mes");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogEventosDiaOpen, setDialogEventosDiaOpen] = useState(false);
  const [dialogSolicitudDiaOpen, setDialogSolicitudDiaOpen] = useState(false);
  const [fechaSeleccionada, setFechaSeleccionada] = useState<Date | null>(null);
  const [eventosDiaSeleccionado, setEventosDiaSeleccionado] = useState<Evento[]>([]);
  const [solicitudDia, setSolicitudDia] = useState({
    fecha_inicio: "",
    fecha_fin: "",
    tipo: "dia_libre" as "vacaciones" | "dia_libre" | "guardia" | "permiso" | "otro",
    horas: "",
    motivo: "",
  });
  const [estadoFichaje, setEstadoFichaje] = useState<"entrada" | "salida" | null>(null);
  const [ultimoFichaje, setUltimoFichaje] = useState<{ tipo: string; fecha_hora: string } | null>(null);
  const [userRoles, setUserRoles] = useState<UserRole[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const [esAdmin, setEsAdmin] = useState(false);
  const [esResponsableTecnico, setEsResponsableTecnico] = useState(false);
  const [permisosCargados, setPermisosCargados] = useState(false);
  const [nuevoEvento, setNuevoEvento] = useState({
    titulo: "",
    descripcion: "",
    fecha: new Date().toISOString().split('T')[0],
    tipo: "ticket" as const,
  });

  useEffect(() => {
    checkUserPermissions();
  }, []);

  useEffect(() => {
    if (userId && permisosCargados) {
    loadEventos();
      loadEstadoFichaje();
    }
  }, [fechaActual, vistaActual, userId, permisosCargados]);

  useEffect(() => {
    if (userId) {
      // Recargar estado de fichaje cada minuto
      const interval = setInterval(() => {
        loadEstadoFichaje();
      }, 60000);
      return () => clearInterval(interval);
    }
  }, [userId]);

  const checkUserPermissions = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast.error("Usuario no autenticado");
        setPermisosCargados(true); // Marcar como cargado para evitar loops
        return;
      }

      setUserId(user.id);

      // Cargar roles del usuario
      const { data: rolesData, error: rolesError } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id);

      if (rolesError) {
        console.error("Error cargando roles:", rolesError);
        toast.error("Error al cargar roles");
        setPermisosCargados(true);
        return;
      }

      const roles = rolesData?.map(r => r.role) || [];
      setUserRoles(roles);

      // Verificar si es admin
      const isAdmin = roles.includes("admin");
      setEsAdmin(isAdmin);

      // Verificar si es responsable técnico (por ahora asumimos que admin también es responsable)
      setEsResponsableTecnico(isAdmin);
      
      setPermisosCargados(true);
    } catch (error) {
      console.error("Error verificando permisos:", error);
      toast.error("Error al verificar permisos");
      setPermisosCargados(true); // Marcar como cargado incluso si hay error
    }
  };

  const loadEventos = async () => {
    if (!userId || !permisosCargados) return;

    try {
      setLoading(true);
      const eventosCombinados: Evento[] = [];

      // Cargar tickets
      let queryTickets = supabase
        .from("tickets")
        .select(`
          id,
          titulo,
          descripcion,
          fecha_creacion,
          estado,
          tickets_tecnicos (
            tecnico_id
          )
        `)
        .neq("estado", "eliminado")
        .order("fecha_creacion", { ascending: false });

      // Si no es admin ni responsable técnico, necesitamos filtrar por técnico asignado
      // Hacemos una consulta separada para obtener los tickets asignados
      let ticketsData;
      if (!esAdmin && !esResponsableTecnico) {
        // Primero obtener los IDs de tickets asignados al técnico
        const { data: ticketsAsignados } = await supabase
          .from("tickets_tecnicos")
          .select("ticket_id")
          .eq("tecnico_id", userId);

        const ticketIds = ticketsAsignados?.map(t => t.ticket_id) || [];
        
        if (ticketIds.length > 0) {
          const { data, error } = await queryTickets.in("id", ticketIds);
      if (error) throw error;
          ticketsData = data;
        } else {
          ticketsData = [];
        }
      } else {
        const { data, error } = await queryTickets;
        if (error) throw error;
        ticketsData = data;
      }

      // Obtener información de técnicos para los tickets
      const ticketIds = (ticketsData || []).map(t => t.id);
      let tecnicosPorTicket: Record<string, any[]> = {};

      if (ticketIds.length > 0) {
        const { data: ticketsTecnicosData, error: ticketsTecnicosError } = await supabase
          .from("tickets_tecnicos")
          .select("ticket_id, tecnico_id")
          .in("ticket_id", ticketIds);

        if (ticketsTecnicosError) {
          console.error("Error cargando técnicos de tickets:", ticketsTecnicosError);
        } else if (ticketsTecnicosData) {
          // Obtener IDs únicos de técnicos
          const tecnicoIds = [...new Set(ticketsTecnicosData.map(tt => tt.tecnico_id))];
          
          // Cargar información de técnicos
          let tecnicosInfo: Record<string, any> = {};
          if (tecnicoIds.length > 0) {
            const { data: perfiles } = await supabase
              .from("profiles")
              .select("id, nombre, apellidos")
              .in("id", tecnicoIds);

            if (perfiles) {
              perfiles.forEach(p => {
                tecnicosInfo[p.id] = p;
              });
            }
          }

          ticketsTecnicosData.forEach((tt: any) => {
            if (!tecnicosPorTicket[tt.ticket_id]) {
              tecnicosPorTicket[tt.ticket_id] = [];
            }
            const tecnico = tecnicosInfo[tt.tecnico_id];
            tecnicosPorTicket[tt.ticket_id].push({
              tecnico_id: tt.tecnico_id,
              tecnico: tecnico,
            });
          });
        }
      }

      // Procesar tickets
      (ticketsData || []).forEach(ticket => {
        const tecnicos = tecnicosPorTicket[ticket.id] || [];
        if (tecnicos.length > 0) {
          tecnicos.forEach((tt: any) => {
            const tecnico = tt.tecnico;
            eventosCombinados.push({
        id: ticket.id,
        fecha: ticket.fecha_creacion,
        tipo: "ticket" as const,
        titulo: ticket.titulo,
        descripcion: ticket.descripcion,
              tecnico_id: tt.tecnico_id,
              tecnico_nombre: tecnico ? `${tecnico.nombre} ${tecnico.apellidos || ''}` : undefined,
            });
          });
        } else {
          // Ticket sin técnico asignado (solo visible para admin/responsable)
          if (esAdmin || esResponsableTecnico) {
            eventosCombinados.push({
              id: ticket.id,
              fecha: ticket.fecha_creacion,
              tipo: "ticket" as const,
              titulo: ticket.titulo,
              descripcion: ticket.descripcion,
            });
          }
        }
      });

      // Cargar fichajes
      let queryFichajes = supabase
        .from("fichajes")
        .select(`
          id,
          tecnico_id,
          tipo,
          fecha_hora,
          notas
        `)
        .order("fecha_hora", { ascending: false });

      if (!esAdmin && !esResponsableTecnico) {
        queryFichajes = queryFichajes.eq("tecnico_id", userId);
      }

      const { data: fichajes, error: fichajesError } = await queryFichajes;

      if (!fichajesError && fichajes) {
        // Obtener información de técnicos para fichajes
        const tecnicoIds = [...new Set(fichajes.map(f => f.tecnico_id))];
        let tecnicosInfo: Record<string, any> = {};

        if (tecnicoIds.length > 0) {
          const { data: perfiles } = await supabase
            .from("profiles")
            .select("id, nombre, apellidos")
            .in("id", tecnicoIds);

          if (perfiles) {
            perfiles.forEach(p => {
              tecnicosInfo[p.id] = p;
            });
          }
        }

        fichajes.forEach((fichaje: any) => {
          const tecnico = tecnicosInfo[fichaje.tecnico_id];
          eventosCombinados.push({
            id: fichaje.id,
            fecha: fichaje.fecha_hora,
            tipo: "fichaje" as const,
            titulo: `Fichaje ${fichaje.tipo === 'entrada' ? 'Entrada' : 'Salida'}`,
            descripcion: fichaje.notas || undefined,
            tecnico_id: fichaje.tecnico_id,
            tecnico_nombre: tecnico ? `${tecnico.nombre} ${tecnico.apellidos || ''}` : undefined,
          });
        });
      }

      // Cargar ausencias
      let queryAusencias = supabase
        .from("ausencias")
        .select(`
          id,
          tecnico_id,
          tipo,
          fecha_inicio,
          fecha_fin,
          motivo,
          aprobado
        `)
        .order("fecha_inicio", { ascending: false });

      if (!esAdmin && !esResponsableTecnico) {
        queryAusencias = queryAusencias.eq("tecnico_id", userId);
      }

      const { data: ausencias, error: ausenciasError } = await queryAusencias;

      if (!ausenciasError && ausencias) {
        // Obtener información de técnicos para ausencias
        const tecnicoIds = [...new Set(ausencias.map(a => a.tecnico_id))];
        let tecnicosInfo: Record<string, any> = {};

        if (tecnicoIds.length > 0) {
          const { data: perfiles } = await supabase
            .from("profiles")
            .select("id, nombre, apellidos")
            .in("id", tecnicoIds);

          if (perfiles) {
            perfiles.forEach(p => {
              tecnicosInfo[p.id] = p;
            });
          }
        }

        ausencias.forEach((ausencia: any) => {
          const tecnico = tecnicosInfo[ausencia.tecnico_id];
          // Determinar estado (usar estado si existe, sino usar aprobado)
          // Si la columna estado no existe aún, usar aprobado como fallback
          const estado = (ausencia.estado !== undefined ? ausencia.estado : (ausencia.aprobado ? "aprobado" : "pendiente")) as "pendiente" | "aprobado" | "rechazado";
          
          // Crear un evento por cada día de ausencia
          const fechaInicio = new Date(ausencia.fecha_inicio);
          const fechaFin = new Date(ausencia.fecha_fin);
          const dias = Math.ceil((fechaFin.getTime() - fechaInicio.getTime()) / (1000 * 60 * 60 * 24)) + 1;

          const tipoLabels: Record<string, string> = {
            vacaciones: "Vacaciones",
            dia_libre: "Día Libre",
            guardia: "Guardia",
            permiso: "Permiso",
            baja: "Baja",
            otro: "Otro"
          };

          for (let i = 0; i < dias; i++) {
            const fecha = new Date(fechaInicio);
            fecha.setDate(fecha.getDate() + i);
            eventosCombinados.push({
              id: `${ausencia.id}-${i}`,
              fecha: fecha.toISOString(),
              tipo: "ausencia" as const,
              titulo: `${tipoLabels[ausencia.tipo] || ausencia.tipo}${ausencia.horas ? ` (${ausencia.horas})` : ''}`,
              descripcion: ausencia.motivo || undefined,
              tecnico_id: ausencia.tecnico_id,
              tecnico_nombre: tecnico ? `${tecnico.nombre} ${tecnico.apellidos || ''}` : undefined,
              estado: estado,
              ausencia_id: ausencia.id,
              horas: ausencia.horas,
            });
          }
        });
      }

      // Filtrar eventos según la vista actual
      const eventosFiltrados = filtrarEventosPorVista(eventosCombinados, vistaActual, fechaActual);
      setEventos(eventosFiltrados);
    } catch (error: any) {
      console.error("Error cargando eventos:", error);
      toast.error(error.message || "Error al cargar eventos");
      // Mantener eventos anteriores si hay error
      setEventos([]);
    } finally {
      setLoading(false);
    }
  };

  const filtrarEventosPorVista = (eventos: Evento[], vista: string, fecha: Date): Evento[] => {
    if (vista === "dia") {
      const inicioDia = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
      const finDia = new Date(inicioDia);
      finDia.setDate(finDia.getDate() + 1);

      return eventos.filter(evento => {
        const fechaEvento = new Date(evento.fecha);
        return fechaEvento >= inicioDia && fechaEvento < finDia;
      });
    } else if (vista === "semana") {
      const inicioSemana = new Date(fecha);
      inicioSemana.setDate(fecha.getDate() - fecha.getDay()); // Domingo
      inicioSemana.setHours(0, 0, 0, 0);
      const finSemana = new Date(inicioSemana);
      finSemana.setDate(inicioSemana.getDate() + 7);

      return eventos.filter(evento => {
        const fechaEvento = new Date(evento.fecha);
        return fechaEvento >= inicioSemana && fechaEvento < finSemana;
      });
    } else if (vista === "año") {
      const inicioAño = new Date(fecha.getFullYear(), 0, 1);
      const finAño = new Date(fecha.getFullYear() + 1, 0, 1);

      return eventos.filter(evento => {
        const fechaEvento = new Date(evento.fecha);
        return fechaEvento >= inicioAño && fechaEvento < finAño;
      });
    } else {
      // Vista mes
      const inicioMes = new Date(fecha.getFullYear(), fecha.getMonth(), 1);
      const finMes = new Date(fecha.getFullYear(), fecha.getMonth() + 1, 1);

      return eventos.filter(evento => {
        const fechaEvento = new Date(evento.fecha);
        return fechaEvento >= inicioMes && fechaEvento < finMes;
      });
    }
  };

  const cambiarFecha = (direccion: number) => {
    const nuevaFecha = new Date(fechaActual);
    
    if (vistaActual === "dia") {
      nuevaFecha.setDate(nuevaFecha.getDate() + direccion);
    } else if (vistaActual === "semana") {
      nuevaFecha.setDate(nuevaFecha.getDate() + (direccion * 7));
    } else if (vistaActual === "año") {
      nuevaFecha.setFullYear(nuevaFecha.getFullYear() + direccion);
    } else {
    nuevaFecha.setMonth(nuevaFecha.getMonth() + direccion);
    }
    
    setFechaActual(nuevaFecha);
  };

  const getTipoColor = (tipo: string, estado?: string) => {
    // Si es ausencia, usar el estado para determinar el color
    if (tipo === "ausencia" && estado) {
      switch (estado) {
        case "pendiente": return "destructive"; // Rojo
        case "aprobado": return "default"; // Verde (usando default que es verde en shadcn)
        case "rechazado": return "secondary"; // Gris
        default: return "destructive";
      }
    }

    switch (tipo) {
      case "ticket": return "default";
      case "venta": return "default";
      case "mantenimiento": return "secondary";
      case "ausencia": return "destructive";
      case "fichaje": return "outline";
      default: return "default";
    }
  };

  const getDiasDelMes = () => {
    const año = fechaActual.getFullYear();
    const mes = fechaActual.getMonth();
    const primerDia = new Date(año, mes, 1);
    const ultimoDia = new Date(año, mes + 1, 0);
    const diasEnMes = ultimoDia.getDate();
    const diaSemanaInicio = primerDia.getDay();

    const dias = [];
    for (let i = 0; i < diaSemanaInicio; i++) {
      dias.push(null);
    }
    for (let i = 1; i <= diasEnMes; i++) {
      dias.push(i);
    }

    return dias;
  };

  const getDiasDeSemana = () => {
    const inicioSemana = new Date(fechaActual);
    inicioSemana.setDate(fechaActual.getDate() - fechaActual.getDay());
    const dias = [];
    for (let i = 0; i < 7; i++) {
      const dia = new Date(inicioSemana);
      dia.setDate(inicioSemana.getDate() + i);
      dias.push(dia);
    }
    return dias;
  };

  const getEventosDelDia = (dia: number | Date) => {
    if (dia instanceof Date) {
      const inicioDia = new Date(dia);
      inicioDia.setHours(0, 0, 0, 0);
      const finDia = new Date(inicioDia);
      finDia.setDate(finDia.getDate() + 1);

      return eventos.filter(evento => {
        const fechaEvento = new Date(evento.fecha);
        return fechaEvento >= inicioDia && fechaEvento < finDia;
      });
    } else {
    const fecha = new Date(fechaActual.getFullYear(), fechaActual.getMonth(), dia);
    return eventos.filter(evento => {
      const fechaEvento = new Date(evento.fecha);
      return fechaEvento.getDate() === dia &&
             fechaEvento.getMonth() === fecha.getMonth() &&
             fechaEvento.getFullYear() === fecha.getFullYear();
    });
    }
  };

  const crearEvento = async () => {
    if (!nuevoEvento.titulo.trim()) {
      toast.error("El título es obligatorio");
      return;
    }

    try {
      if (nuevoEvento.tipo === "ticket") {
      const { error } = await supabase
        .from("tickets")
        .insert({
          titulo: nuevoEvento.titulo,
          descripcion: nuevoEvento.descripcion,
          estado: "activo",
          fecha_creacion: nuevoEvento.fecha,
        });

      if (error) throw error;
      }

      toast.success("Evento creado exitosamente");
      setDialogOpen(false);
      setNuevoEvento({
        titulo: "",
        descripcion: "",
        fecha: new Date().toISOString().split('T')[0],
        tipo: "ticket",
      });
      loadEventos();
    } catch (error) {
      console.error("Error creando evento:", error);
      toast.error("Error al crear evento");
    }
  };

  const solicitarDiaLibre = async () => {
    if (!userId) {
      toast.error("Usuario no autenticado");
      return;
    }

    if (!solicitudDia.fecha_inicio) {
      toast.error("La fecha de inicio es obligatoria");
      return;
    }

    if (!solicitudDia.motivo.trim()) {
      toast.error("El motivo es obligatorio");
      return;
    }

    try {
      const fechaFin = solicitudDia.fecha_fin || solicitudDia.fecha_inicio;

      // Crear la ausencia
      const { data: ausencia, error: ausenciaError } = await supabase
        .from("ausencias")
        .insert({
          tecnico_id: userId,
          tipo: solicitudDia.tipo,
          fecha_inicio: solicitudDia.fecha_inicio,
          fecha_fin: fechaFin,
          motivo: solicitudDia.motivo,
          horas: solicitudDia.horas || null,
          estado: "pendiente",
          aprobado: false,
        })
        .select()
        .single();

      if (ausenciaError) throw ausenciaError;

      // Obtener información del técnico
      const { data: perfil } = await supabase
        .from("profiles")
        .select("nombre, apellidos")
        .eq("id", userId)
        .single();

      const nombreTecnico = perfil ? `${perfil.nombre} ${perfil.apellidos || ''}` : "Un técnico";

      // Enviar notificación a todos los administradores
      const { data: admins } = await supabase
        .from("user_roles")
        .select("user_id")
        .eq("role", "admin");

      if (admins && admins.length > 0) {
        const tipoLabels: Record<string, string> = {
          vacaciones: "Vacaciones",
          dia_libre: "Día Libre",
          guardia: "Guardia",
          permiso: "Permiso",
          otro: "Otro"
        };

        const notificaciones = admins.map(admin => ({
          usuario_id: admin.user_id,
          tipo: "warning",
          titulo: "Solicitud de Ausencia",
          mensaje: `${nombreTecnico} ha solicitado ${tipoLabels[solicitudDia.tipo] || solicitudDia.tipo} del ${new Date(solicitudDia.fecha_inicio).toLocaleDateString('es-ES')}${solicitudDia.fecha_fin && solicitudDia.fecha_fin !== solicitudDia.fecha_inicio ? ` al ${new Date(solicitudDia.fecha_fin).toLocaleDateString('es-ES')}` : ''}. Motivo: ${solicitudDia.motivo}`,
          link: `/dietario`,
          leida: false,
        }));

        await supabase.from("notificaciones").insert(notificaciones);
      }

      toast.success("Solicitud enviada. El administrador será notificado.");
      setDialogSolicitudDiaOpen(false);
      setSolicitudDia({
        fecha_inicio: "",
        fecha_fin: "",
        tipo: "dia_libre",
        horas: "",
        motivo: "",
      });
      loadEventos();
    } catch (error: any) {
      console.error("Error solicitando día libre:", error);
      toast.error(error.message || "Error al enviar solicitud");
    }
  };

  const aprobarRechazarAusencia = async (ausenciaId: string, aprobar: boolean) => {
    if (!esAdmin) {
      toast.error("Solo los administradores pueden aprobar solicitudes");
      return;
    }

    try {
      const { error } = await supabase
        .from("ausencias")
        .update({
          estado: aprobar ? "aprobado" : "rechazado",
          aprobado: aprobar,
          aprobado_por: userId,
          fecha_aprobacion: new Date().toISOString(),
        })
        .eq("id", ausenciaId);

      if (error) throw error;

      // Obtener información de la ausencia para notificar al técnico
      const { data: ausencia } = await supabase
        .from("ausencias")
        .select("tecnico_id, tipo, fecha_inicio, fecha_fin")
        .eq("id", ausenciaId)
        .single();

      if (ausencia) {
        // Enviar notificación al técnico
        await supabase.from("notificaciones").insert({
          usuario_id: ausencia.tecnico_id,
          tipo: aprobar ? "success" : "error",
          titulo: aprobar ? "Solicitud Aprobada" : "Solicitud Rechazada",
          mensaje: `Tu solicitud de ${ausencia.tipo} del ${new Date(ausencia.fecha_inicio).toLocaleDateString('es-ES')} ha sido ${aprobar ? "aprobada" : "rechazada"}.`,
          link: `/dietario`,
          leida: false,
        });
      }

      toast.success(aprobar ? "Solicitud aprobada" : "Solicitud rechazada");
      loadEventos();
    } catch (error: any) {
      console.error("Error aprobando/rechazando ausencia:", error);
      toast.error(error.message || "Error al procesar solicitud");
    }
  };

  const loadEstadoFichaje = async () => {
    if (!userId) return;

    try {
      // Obtener el último fichaje del día actual
      const hoy = new Date();
      hoy.setHours(0, 0, 0, 0);
      const manana = new Date(hoy);
      manana.setDate(manana.getDate() + 1);

      const { data: fichajes, error } = await supabase
        .from("fichajes")
        .select("tipo, fecha_hora")
        .eq("tecnico_id", userId)
        .gte("fecha_hora", hoy.toISOString())
        .lt("fecha_hora", manana.toISOString())
        .order("fecha_hora", { ascending: false })
        .limit(1);

      if (error) {
        console.error("Error cargando estado de fichaje:", error);
        return;
      }

      if (fichajes && fichajes.length > 0) {
        setUltimoFichaje(fichajes[0]);
        // Si el último fichaje es entrada, el siguiente debe ser salida
        setEstadoFichaje(fichajes[0].tipo === "entrada" ? "salida" : "entrada");
      } else {
        setUltimoFichaje(null);
        setEstadoFichaje("entrada");
      }
    } catch (error: any) {
      console.error("Error cargando estado de fichaje:", error);
      // No mostrar toast para evitar spam, solo log
    }
  };

  const handleFichar = async () => {
    if (!userId) {
      toast.error("Usuario no autenticado");
      return;
    }

    try {
      const tipoFichaje = estadoFichaje === "entrada" ? "entrada" : "salida";
      
      const { error } = await supabase
        .from("fichajes")
        .insert({
          tecnico_id: userId,
          tipo: tipoFichaje,
          fecha_hora: new Date().toISOString(),
        });

      if (error) throw error;

      toast.success(`Fichaje de ${tipoFichaje} registrado correctamente`);
      await loadEstadoFichaje();
      await loadEventos();
    } catch (error: any) {
      console.error("Error registrando fichaje:", error);
      toast.error(error.message || "Error al registrar fichaje");
    }
  };

  const handleDiaClick = (dia: number | Date) => {
    let fecha: Date;
    if (dia instanceof Date) {
      fecha = dia;
    } else {
      fecha = new Date(fechaActual.getFullYear(), fechaActual.getMonth(), dia);
    }
    
    // Obtener eventos del día seleccionado
    const eventosDelDia = getEventosDelDia(fecha);
    setEventosDiaSeleccionado(eventosDelDia);
    setFechaSeleccionada(fecha);
    setDialogEventosDiaOpen(true);
  };

  const meses = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
  ];

  const diasSemana = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

  const renderVistaMes = () => (
    <div className="grid grid-cols-7 gap-2">
      {diasSemana.map((dia) => (
        <div key={dia} className="text-center font-semibold text-sm text-muted-foreground p-2">
          {dia}
        </div>
      ))}

      {getDiasDelMes().map((dia, index) => {
        if (dia === null) {
          return <div key={`empty-${index}`} className="min-h-24 border rounded-lg bg-muted/20" />;
        }

        const eventosDelDia = getEventosDelDia(dia);
        const esHoy = 
          dia === new Date().getDate() &&
          fechaActual.getMonth() === new Date().getMonth() &&
          fechaActual.getFullYear() === new Date().getFullYear();

    return (
          <div
            key={dia}
            onClick={() => handleDiaClick(dia)}
            className={`min-h-24 border rounded-lg p-2 cursor-pointer ${
              esHoy ? "bg-primary/5 border-primary" : "bg-card"
            } hover:shadow-md transition-shadow`}
          >
            <div className={`text-sm font-semibold mb-2 ${esHoy ? "text-primary" : ""}`}>
              {dia}
            </div>
            <div className="space-y-1">
              {eventosDelDia.slice(0, 3).map((evento) => {
                const esPendiente = evento.tipo === "ausencia" && evento.estado === "pendiente";
                const esAprobado = evento.tipo === "ausencia" && evento.estado === "aprobado";
                return (
                  <div
                    key={evento.id}
                    className={`text-xs p-1 rounded truncate cursor-pointer hover:opacity-80 ${
                      esPendiente 
                        ? "bg-red-500/20 text-red-700 border border-red-500/30" 
                        : esAprobado
                        ? "bg-green-500/20 text-green-700 border border-green-500/30"
                        : "bg-primary/10 text-primary hover:bg-primary/20"
                    }`}
                    title={evento.titulo}
                  >
                    {evento.titulo}
                  </div>
                );
              })}
              {eventosDelDia.length > 3 && (
                <div className="text-xs text-muted-foreground">
                  +{eventosDelDia.length - 3} más
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );

  const renderVistaSemana = () => {
    const dias = getDiasDeSemana();
    return (
      <div className="grid grid-cols-7 gap-2">
        {diasSemana.map((dia) => (
          <div key={dia} className="text-center font-semibold text-sm text-muted-foreground p-2">
            {dia}
          </div>
        ))}
        {dias.map((dia, index) => {
          const eventosDelDia = getEventosDelDia(dia);
          const esHoy = 
            dia.getDate() === new Date().getDate() &&
            dia.getMonth() === new Date().getMonth() &&
            dia.getFullYear() === new Date().getFullYear();

          return (
            <div
              key={index}
              onClick={() => handleDiaClick(dia)}
              className={`min-h-32 border rounded-lg p-2 cursor-pointer ${
                esHoy ? "bg-primary/5 border-primary" : "bg-card"
              } hover:shadow-md transition-shadow`}
            >
              <div className={`text-sm font-semibold mb-2 ${esHoy ? "text-primary" : ""}`}>
                {dia.getDate()}
              </div>
              <div className="space-y-1">
                {eventosDelDia.slice(0, 5).map((evento) => {
                  const esPendiente = evento.tipo === "ausencia" && evento.estado === "pendiente";
                  const esAprobado = evento.tipo === "ausencia" && evento.estado === "aprobado";
                  return (
                    <div
                      key={evento.id}
                      className={`text-xs p-1 rounded truncate cursor-pointer hover:opacity-80 ${
                        esPendiente 
                          ? "bg-red-500/20 text-red-700 border border-red-500/30" 
                          : esAprobado
                          ? "bg-green-500/20 text-green-700 border border-green-500/30"
                          : "bg-primary/10 text-primary hover:bg-primary/20"
                      }`}
                      title={evento.titulo}
                    >
                      {evento.titulo}
                    </div>
                  );
                })}
                {eventosDelDia.length > 5 && (
                  <div className="text-xs text-muted-foreground">
                    +{eventosDelDia.length - 5} más
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderVistaDia = () => {
    const eventosDelDia = getEventosDelDia(fechaActual);
    return (
      <div className="space-y-4">
        <div className="text-center p-4 border rounded-lg bg-muted/30">
          <h3 className="text-lg font-semibold">
            {fechaActual.toLocaleDateString('es-ES', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
          </h3>
        </div>
        {eventosDelDia.length === 0 ? (
          <p className="text-center text-muted-foreground py-8">No hay eventos este día</p>
        ) : (
          <div className="space-y-2">
            {eventosDelDia.map((evento) => (
              <div
                key={evento.id}
                className="flex items-center justify-between p-4 border rounded-lg hover:bg-muted/50"
              >
                <div className="flex items-center gap-3 flex-1">
                  <div className="flex flex-col items-center min-w-[60px]">
                    <Clock className="h-4 w-4 text-muted-foreground" />
                    <span className="text-xs text-muted-foreground mt-1">
                      {new Date(evento.fecha).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <div className="flex-1">
                    <p className="font-medium">{evento.titulo}</p>
                    {evento.descripcion && (
                      <p className="text-sm text-muted-foreground">{evento.descripcion}</p>
                    )}
                    {evento.tecnico_nombre && (
                      <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                        <User className="h-3 w-3" />
                        {evento.tecnico_nombre}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={getTipoColor(evento.tipo, evento.estado)}>
                    {evento.tipo}
                    {evento.estado && evento.tipo === "ausencia" && (
                      <span className="ml-1">
                        {evento.estado === "pendiente" && <AlertCircle className="h-3 w-3 inline" />}
                        {evento.estado === "aprobado" && <CheckCircle className="h-3 w-3 inline" />}
                        {evento.estado === "rechazado" && <XCircle className="h-3 w-3 inline" />}
                      </span>
                    )}
                  </Badge>
                  {esAdmin && evento.tipo === "ausencia" && evento.estado === "pendiente" && evento.ausencia_id && (
                    <div className="flex gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-6 px-2 text-xs"
                        onClick={(e) => {
                          e.stopPropagation();
                          aprobarRechazarAusencia(evento.ausencia_id!, true);
                        }}
                      >
                        <CheckCircle className="h-3 w-3 mr-1" />
                        Aprobar
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-6 px-2 text-xs"
                        onClick={(e) => {
                          e.stopPropagation();
                          aprobarRechazarAusencia(evento.ausencia_id!, false);
                        }}
                      >
                        <XCircle className="h-3 w-3 mr-1" />
                        Rechazar
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderVistaAño = () => {
    const mesesDelAño = [];
    for (let mes = 0; mes < 12; mes++) {
      const fechaMes = new Date(fechaActual.getFullYear(), mes, 1);
      const eventosDelMes = eventos.filter(evento => {
        const fechaEvento = new Date(evento.fecha);
        return fechaEvento.getMonth() === mes && fechaEvento.getFullYear() === fechaActual.getFullYear();
      });
      mesesDelAño.push({ mes, fechaMes, eventos: eventosDelMes });
    }

    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {mesesDelAño.map(({ mes, fechaMes, eventos: eventosMes }) => (
          <Card key={mes} className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => {
            setFechaActual(fechaMes);
            setVistaActual("mes");
          }}>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">{meses[mes]}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {eventosMes.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Sin eventos</p>
                ) : (
                  <>
                    <p className="text-sm font-semibold">{eventosMes.length} evento(s)</p>
                    {eventosMes.slice(0, 3).map((evento) => (
                      <div key={evento.id} className="text-xs p-1 rounded bg-primary/10 text-primary truncate">
                        {evento.titulo}
                      </div>
                    ))}
                    {eventosMes.length > 3 && (
                      <p className="text-xs text-muted-foreground">+{eventosMes.length - 3} más</p>
                    )}
                  </>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  };

  const getTituloVista = () => {
    if (vistaActual === "dia") {
      return fechaActual.toLocaleDateString('es-ES', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    } else if (vistaActual === "semana") {
      const inicioSemana = new Date(fechaActual);
      inicioSemana.setDate(fechaActual.getDate() - fechaActual.getDay());
      const finSemana = new Date(inicioSemana);
      finSemana.setDate(inicioSemana.getDate() + 6);
      return `${inicioSemana.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} - ${finSemana.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })}`;
    } else if (vistaActual === "año") {
      return fechaActual.getFullYear().toString();
    } else {
      return `${meses[fechaActual.getMonth()]} ${fechaActual.getFullYear()}`;
    }
  };

  if (!permisosCargados || (loading && !userId)) {
    return (
      <div className="flex items-center justify-center h-full min-h-[400px]">
        <div className="text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto mb-4"></div>
          <p className="text-muted-foreground">Cargando calendario...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Dietario</h1>
          <p className="text-muted-foreground">
            {esAdmin || esResponsableTecnico 
              ? "Calendario de actividades de todos los técnicos" 
              : "Tu calendario de actividades y planificación"}
          </p>
        </div>
        <div className="flex gap-2">
          <Dialog open={dialogSolicitudDiaOpen} onOpenChange={setDialogSolicitudDiaOpen}>
            <DialogTrigger asChild>
              <Button variant="outline">
                <CalendarIcon className="h-4 w-4 mr-2" />
                Solicitar Día Libre
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Solicitar Día Libre / Ausencia</DialogTitle>
                <DialogDescription>
                  Completa el formulario para solicitar un día libre, vacaciones, guardia, etc.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 mt-4">
                <div className="space-y-2">
                  <Label>Tipo de Solicitud</Label>
                  <Select
                    value={solicitudDia.tipo}
                    onValueChange={(value: any) => setSolicitudDia({ ...solicitudDia, tipo: value })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="vacaciones">Vacaciones</SelectItem>
                      <SelectItem value="dia_libre">Día Libre</SelectItem>
                      <SelectItem value="guardia">Guardia</SelectItem>
                      <SelectItem value="permiso">Permiso</SelectItem>
                      <SelectItem value="otro">Otro</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Fecha de Inicio *</Label>
                  <Input
                    type="date"
                    value={solicitudDia.fecha_inicio}
                    onChange={(e) => setSolicitudDia({ ...solicitudDia, fecha_inicio: e.target.value })}
                    min={new Date().toISOString().split('T')[0]}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Fecha de Fin (opcional, dejar vacío para un solo día)</Label>
                  <Input
                    type="date"
                    value={solicitudDia.fecha_fin}
                    onChange={(e) => setSolicitudDia({ ...solicitudDia, fecha_fin: e.target.value })}
                    min={solicitudDia.fecha_inicio || new Date().toISOString().split('T')[0]}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Horas (opcional)</Label>
                  <Input
                    type="text"
                    value={solicitudDia.horas}
                    onChange={(e) => setSolicitudDia({ ...solicitudDia, horas: e.target.value })}
                    placeholder="Ej: 08:00-14:00"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Motivo *</Label>
                  <Textarea
                    value={solicitudDia.motivo}
                    onChange={(e) => setSolicitudDia({ ...solicitudDia, motivo: e.target.value })}
                    placeholder="Describe el motivo de tu solicitud..."
                    rows={4}
                  />
                </div>
                <div className="flex gap-2 pt-2">
                  <Button onClick={solicitarDiaLibre} className="flex-1">
                    Enviar Solicitud
                  </Button>
                  <Button variant="outline" onClick={() => setDialogSolicitudDiaOpen(false)}>
                    Cancelar
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 mr-2" />
              Nuevo Evento
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Crear Nuevo Evento</DialogTitle>
              <DialogDescription>
                Agrega un nuevo evento al calendario
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Título</Label>
                <Input
                  value={nuevoEvento.titulo}
                  onChange={(e) => setNuevoEvento({ ...nuevoEvento, titulo: e.target.value })}
                  placeholder="Título del evento"
                />
              </div>
              <div className="space-y-2">
                <Label>Fecha</Label>
                <Input
                  type="date"
                  value={nuevoEvento.fecha}
                  onChange={(e) => setNuevoEvento({ ...nuevoEvento, fecha: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Tipo</Label>
                <Select
                  value={nuevoEvento.tipo}
                  onValueChange={(value: any) => setNuevoEvento({ ...nuevoEvento, tipo: value })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ticket">Ticket</SelectItem>
                    <SelectItem value="venta">Venta</SelectItem>
                    <SelectItem value="mantenimiento">Mantenimiento</SelectItem>
                    <SelectItem value="ausencia">Ausencia</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Descripción</Label>
                <Textarea
                  value={nuevoEvento.descripcion}
                  onChange={(e) => setNuevoEvento({ ...nuevoEvento, descripcion: e.target.value })}
                  placeholder="Descripción del evento (opcional)"
                  rows={3}
                />
              </div>
              <Button onClick={crearEvento} className="w-full">
                Crear Evento
              </Button>
            </div>
          </DialogContent>
        </Dialog>
        </div>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Button variant="outline" size="icon" onClick={() => cambiarFecha(-1)}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <CardTitle className="text-xl">
                {getTituloVista()}
              </CardTitle>
              <Button variant="outline" size="icon" onClick={() => cambiarFecha(1)}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
            <div className="flex gap-2">
              <Button
                variant={vistaActual === "dia" ? "default" : "outline"}
                size="sm"
                onClick={() => {
                  setVistaActual("dia");
                  setFechaActual(new Date());
                }}
              >
                Día
              </Button>
              <Button
                variant={vistaActual === "semana" ? "default" : "outline"}
                size="sm"
                onClick={() => {
                  setVistaActual("semana");
                  setFechaActual(new Date());
                }}
              >
                Semana
              </Button>
              <Button
                variant={vistaActual === "mes" ? "default" : "outline"}
                size="sm"
                onClick={() => {
                  setVistaActual("mes");
                  setFechaActual(new Date());
                }}
              >
                Mes
              </Button>
              <Button
                variant={vistaActual === "año" ? "default" : "outline"}
                size="sm"
                onClick={() => {
                  setVistaActual("año");
                  setFechaActual(new Date());
                }}
              >
                Año
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {vistaActual === "dia" && renderVistaDia()}
          {vistaActual === "semana" && renderVistaSemana()}
          {vistaActual === "mes" && renderVistaMes()}
          {vistaActual === "año" && renderVistaAño()}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            Eventos {vistaActual === "dia" ? "del Día" : vistaActual === "semana" ? "de la Semana" : vistaActual === "año" ? "del Año" : "del Mes"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {eventos.length === 0 ? (
            <p className="text-muted-foreground text-center py-4">
              No hay eventos {vistaActual === "dia" ? "este día" : vistaActual === "semana" ? "esta semana" : vistaActual === "año" ? "este año" : "este mes"}
            </p>
          ) : (
            <div className="space-y-2">
              {eventos.slice(0, 20).map((evento) => (
                <div key={evento.id} className="flex items-center justify-between p-3 border rounded-lg hover:bg-muted/50">
                  <div className="flex items-center gap-3 flex-1">
                    <div className="flex flex-col items-center min-w-[80px]">
                      <CalendarIcon className="h-4 w-4 text-muted-foreground" />
                      <span className="text-xs text-muted-foreground mt-1">
                        {new Date(evento.fecha).toLocaleDateString('es-ES')}
                      </span>
                    </div>
                    <div className="flex-1">
                      <p className="font-medium">{evento.titulo}</p>
                      {evento.descripcion && (
                        <p className="text-sm text-muted-foreground">{evento.descripcion}</p>
                      )}
                      {evento.tecnico_nombre && (esAdmin || esResponsableTecnico) && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                          <User className="h-3 w-3" />
                          {evento.tecnico_nombre}
                        </p>
                      )}
                    </div>
                  </div>
                  <Badge variant={getTipoColor(evento.tipo)}>
                    {evento.tipo}
                  </Badge>
                </div>
              ))}
              {eventos.length > 20 && (
                <p className="text-sm text-muted-foreground text-center pt-2">
                  Mostrando 20 de {eventos.length} eventos
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Sistema de Fichaje</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="h-5 w-5 text-muted-foreground" />
                  <span className="font-medium">Estado Actual</span>
                </div>
                <Badge variant={estadoFichaje === "entrada" ? "default" : "secondary"}>
                  {estadoFichaje === "entrada" ? "Sin fichar" : "Fichado"}
                </Badge>
              </div>
              <Button 
                className="w-full" 
                variant="outline"
                onClick={handleFichar}
                disabled={!userId}
              >
                Fichar {estadoFichaje === "entrada" ? "Entrada" : "Salida"}
              </Button>
              {ultimoFichaje && (
              <p className="text-sm text-muted-foreground text-center">
                  Último fichaje: {new Date(ultimoFichaje.fecha_hora).toLocaleString('es-ES', { 
                    day: '2-digit', 
                    month: '2-digit', 
                    hour: '2-digit', 
                    minute: '2-digit' 
                  })} ({ultimoFichaje.tipo === "entrada" ? "Entrada" : "Salida"})
                </p>
              )}
              {!ultimoFichaje && (
                <p className="text-sm text-muted-foreground text-center">
                  No hay fichajes registrados hoy
              </p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Inventario Mensual</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Checklist de materiales de la furgoneta
              </p>
              <Button className="w-full" variant="outline">
                Ver Checklist
              </Button>
              <p className="text-sm text-center">
                <span className="font-medium text-warning">Pendiente</span> · Próxima revisión: 01/12/2024
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Diálogo para mostrar eventos del día */}
      <Dialog open={dialogEventosDiaOpen} onOpenChange={setDialogEventosDiaOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Tareas del {fechaSeleccionada?.toLocaleDateString('es-ES', { 
                weekday: 'long', 
                year: 'numeric', 
                month: 'long', 
                day: 'numeric' 
              })}
            </DialogTitle>
            <DialogDescription>
              Eventos y tareas programadas para este día
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            {eventosDiaSeleccionado.length === 0 ? (
              <div className="text-center py-8">
                <p className="text-muted-foreground mb-4">No hay eventos programados para este día</p>
                <Button
                  onClick={() => {
                    setDialogEventosDiaOpen(false);
                    if (fechaSeleccionada) {
                      setNuevoEvento({
                        ...nuevoEvento,
                        fecha: fechaSeleccionada.toISOString().split('T')[0],
                      });
                      setDialogOpen(true);
                    }
                  }}
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Crear Nuevo Evento
                </Button>
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  {eventosDiaSeleccionado.map((evento) => {
                    const esPendiente = evento.tipo === "ausencia" && evento.estado === "pendiente";
                    const esAprobado = evento.tipo === "ausencia" && evento.estado === "aprobado";
                    return (
                      <div
                        key={evento.id}
                        className={`flex items-start justify-between p-4 border rounded-lg hover:bg-muted/50 ${
                          esPendiente ? "border-red-500/30 bg-red-50/50" : esAprobado ? "border-green-500/30 bg-green-50/50" : ""
                        }`}
                      >
                        <div className="flex items-start gap-3 flex-1">
                          <div className="flex flex-col items-center min-w-[80px]">
                            <Clock className="h-4 w-4 text-muted-foreground" />
                            <span className="text-xs text-muted-foreground mt-1">
                              {new Date(evento.fecha).toLocaleTimeString('es-ES', { 
                                hour: '2-digit', 
                                minute: '2-digit' 
                              })}
                            </span>
                          </div>
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <p className="font-medium">{evento.titulo}</p>
                              {evento.estado && evento.tipo === "ausencia" && (
                                <Badge 
                                  variant={evento.estado === "pendiente" ? "destructive" : evento.estado === "aprobado" ? "default" : "secondary"}
                                  className="text-xs"
                                >
                                  {evento.estado === "pendiente" && <AlertCircle className="h-3 w-3 mr-1" />}
                                  {evento.estado === "aprobado" && <CheckCircle className="h-3 w-3 mr-1" />}
                                  {evento.estado === "rechazado" && <XCircle className="h-3 w-3 mr-1" />}
                                  {evento.estado}
                                </Badge>
                              )}
                            </div>
                            {evento.descripcion && (
                              <p className="text-sm text-muted-foreground mt-1">{evento.descripcion}</p>
                            )}
                            {evento.horas && (
                              <p className="text-xs text-muted-foreground mt-1">Horas: {evento.horas}</p>
                            )}
                            {evento.tecnico_nombre && (esAdmin || esResponsableTecnico) && (
                              <p className="text-xs text-muted-foreground flex items-center gap-1 mt-2">
                                <User className="h-3 w-3" />
                                {evento.tecnico_nombre}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-2">
                          <Badge variant={getTipoColor(evento.tipo, evento.estado)}>
                            {evento.tipo}
                          </Badge>
                          {esAdmin && evento.tipo === "ausencia" && evento.estado === "pendiente" && evento.ausencia_id && (
                            <div className="flex gap-1">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-xs"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  aprobarRechazarAusencia(evento.ausencia_id!, true);
                                  setDialogEventosDiaOpen(false);
                                }}
                              >
                                <CheckCircle className="h-3 w-3 mr-1" />
                                Aprobar
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-xs"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  aprobarRechazarAusencia(evento.ausencia_id!, false);
                                  setDialogEventosDiaOpen(false);
                                }}
                              >
                                <XCircle className="h-3 w-3 mr-1" />
                                Rechazar
                              </Button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="pt-4 border-t">
                  <Button
                    className="w-full"
                    onClick={() => {
                      setDialogEventosDiaOpen(false);
                      if (fechaSeleccionada) {
                        setNuevoEvento({
                          ...nuevoEvento,
                          fecha: fechaSeleccionada.toISOString().split('T')[0],
                        });
                        setDialogOpen(true);
                      }
                    }}
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Agregar Evento a este Día
                  </Button>
                </div>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Dietario;
