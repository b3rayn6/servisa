import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { ArrowLeft } from "lucide-react";

interface Etiqueta {
  id: string;
  nombre: string;
  color: string;
}

interface Cliente {
  id: string;
  nombre: string;
}

interface Tecnico {
  id: string;
  nombre: string;
  email: string;
}

const NuevoTicket = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const clienteIdParam = searchParams.get('cliente');
  const [loading, setLoading] = useState(false);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [clienteSearch, setClienteSearch] = useState("");
  const [tecnicos, setTecnicos] = useState<Tecnico[]>([]);
  const [etiquetas, setEtiquetas] = useState<Etiqueta[]>([]);
  const [formData, setFormData] = useState({
    titulo: "",
    descripcion: "",
    prioridad: "media",
    cliente_id: clienteIdParam || "",
    cliente_manual: "",
    tecnicos_asignados: [] as string[],
    etiquetas_seleccionadas: [] as string[],
  });

  useEffect(() => {
    loadClientes();
    loadTecnicos();
    loadEtiquetas();
  }, []);

  useEffect(() => {
    if (clienteIdParam) {
      setFormData(prev => ({ ...prev, cliente_id: clienteIdParam }));
    }
  }, [clienteIdParam]);

  const loadClientes = async () => {
    try {
      const { data, error } = await supabase
        .from("clientes")
        .select("id, nombre")
        .eq("activo", true)
        .order("nombre");

      if (error) throw error;
      setClientes(data || []);
    } catch (error) {
      console.error("Error cargando clientes:", error);
      toast.error("Error al cargar clientes");
      setClientes([]);
    }
  };

  const loadTecnicos = async () => {
    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, nombre, email")
        .eq("activo", true)
        .order("nombre");

      if (error) throw error;
      setTecnicos(data || []);
    } catch (error) {
      console.error("Error cargando técnicos:", error);
      toast.error("Error al cargar técnicos");
      setTecnicos([]);
    }
  };

  const loadEtiquetas = async () => {
    try {
      const { data, error } = await supabase
        .from("etiquetas_tickets")
        .select("*")
        .order("nombre");

      if (error) throw error;
      setEtiquetas(data || []);
    } catch (error) {
      console.error("Error cargando etiquetas:", error);
      toast.error("Error al cargar etiquetas");
      setEtiquetas([]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) throw new Error("Usuario no autenticado");

      const clienteIdFinal = formData.cliente_manual ? null : (formData.cliente_id || null);
      const descripcionFinal = formData.cliente_manual
        ? `Cliente (manual): ${formData.cliente_manual}\n${formData.descripcion || ""}`
        : formData.descripcion;

      // Crear ticket
      const { data: ticket, error: ticketError } = await supabase
        .from("tickets")
        .insert([{
          titulo: formData.titulo,
          descripcion: descripcionFinal,
          prioridad: formData.prioridad,
          cliente_id: clienteIdFinal,
          created_by: userData.user.id,
        }])
        .select()
        .single();

      if (ticketError) throw ticketError;

      // Asignar técnicos
      if (formData.tecnicos_asignados.length > 0) {
        const asignaciones = formData.tecnicos_asignados.map(tecnico_id => ({
          ticket_id: ticket.id,
          tecnico_id,
        }));

        const { error: asignError } = await supabase
          .from("tickets_tecnicos")
          .insert(asignaciones);

        if (asignError) throw asignError;
      }

      // Asignar etiquetas
      if (formData.etiquetas_seleccionadas.length > 0) {
        const etiquetasAsignacion = formData.etiquetas_seleccionadas.map(etiqueta_id => ({
          ticket_id: ticket.id,
          etiqueta_id,
        }));

        const { error: etiquetasError } = await supabase
          .from("tickets_etiquetas")
          .insert(etiquetasAsignacion);

        if (etiquetasError) throw etiquetasError;
      }

      toast.success("Ticket creado exitosamente");
      // Pequeño delay para permitir que el toast se renderice antes de navegar
      setTimeout(() => {
        navigate(`/tickets/${ticket.id}`);
      }, 100);
    } catch (error: any) {
      console.error("Error creando ticket:", error);
      toast.error(error.message || "Error al crear ticket");
    } finally {
      setLoading(false);
    }
  };

  const toggleTecnico = (tecnicoId: string) => {
    setFormData(prev => ({
      ...prev,
      tecnicos_asignados: prev.tecnicos_asignados.includes(tecnicoId)
        ? prev.tecnicos_asignados.filter(id => id !== tecnicoId)
        : [...prev.tecnicos_asignados, tecnicoId]
    }));
  };

  const toggleEtiqueta = (etiquetaId: string) => {
    setFormData(prev => ({
      ...prev,
      etiquetas_seleccionadas: prev.etiquetas_seleccionadas.includes(etiquetaId)
        ? prev.etiquetas_seleccionadas.filter(id => id !== etiquetaId)
        : [...prev.etiquetas_seleccionadas, etiquetaId]
    }));
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" onClick={() => navigate("/tickets")}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="text-3xl font-bold">Nuevo Ticket</h1>
          <p className="text-muted-foreground">Crea un nuevo ticket de servicio técnico</p>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <Card>
          <CardHeader>
            <CardTitle>Información del Ticket</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="titulo">Título *</Label>
                <Input
                  id="titulo"
                  value={formData.titulo}
                  onChange={(e) => setFormData({ ...formData, titulo: e.target.value })}
                  required
                  placeholder="Ej: Reparación TPV no enciende"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="cliente">Cliente</Label>
                <div className="space-y-2">
                  <Input
                    placeholder="Buscar cliente..."
                    value={clienteSearch}
                    onChange={(e) => setClienteSearch(e.target.value)}
                  />
                  {clientes.length > 0 ? (
                    <Select
                      value={formData.cliente_id || undefined}
                      onValueChange={(value) => {
                        setFormData({ ...formData, cliente_id: value, cliente_manual: "" });
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Seleccionar cliente" />
                      </SelectTrigger>
                      <SelectContent>
                        {clientes.filter((c) =>
                          c.nombre.toLowerCase().includes(clienteSearch.toLowerCase())
                        ).length > 0 ? (
                          clientes.filter((c) =>
                            c.nombre.toLowerCase().includes(clienteSearch.toLowerCase())
                          ).map((cliente) => (
                            <SelectItem key={cliente.id} value={cliente.id}>
                              {cliente.nombre}
                            </SelectItem>
                          ))
                        ) : (
                          <SelectItem value="__no_results__" disabled>
                            Sin resultados
                          </SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                  ) : (
                    <div className="p-2 text-sm text-muted-foreground border rounded-md">
                      No hay clientes disponibles
                    </div>
                  )}
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Cliente manual (no en base de datos)</Label>
                    <Input
                      placeholder="Escribe el nombre del cliente"
                      value={formData.cliente_manual}
                      onChange={(e) => setFormData({ ...formData, cliente_manual: e.target.value, cliente_id: "" })}
                    />
                    <p className="text-xs text-muted-foreground">
                      Si rellenas este campo, no se asignará un cliente de la lista y se guardará como texto.
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="prioridad">Prioridad *</Label>
                <Select value={formData.prioridad} onValueChange={(value) => setFormData({ ...formData, prioridad: value })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="baja">Baja</SelectItem>
                    <SelectItem value="media">Media</SelectItem>
                    <SelectItem value="alta">Alta</SelectItem>
                    <SelectItem value="urgente">Urgente</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="descripcion">Descripción</Label>
                <Textarea
                  id="descripcion"
                  value={formData.descripcion}
                  onChange={(e) => setFormData({ ...formData, descripcion: e.target.value })}
                  placeholder="Describe el problema o tarea..."
                  rows={4}
                />
              </div>

              <div className="space-y-2 md:col-span-2">
                <Label>Técnicos Asignados</Label>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 p-4 border rounded-md">
                  {tecnicos.length === 0 ? (
                    <p className="text-sm text-muted-foreground col-span-2">No hay técnicos disponibles</p>
                  ) : (
                    tecnicos.map((tecnico) => (
                      <div key={tecnico.id} className="flex items-center space-x-2">
                        <input
                          type="checkbox"
                          id={`tecnico-${tecnico.id}`}
                          checked={formData.tecnicos_asignados.includes(tecnico.id)}
                          onChange={() => toggleTecnico(tecnico.id)}
                          className="h-4 w-4 rounded border-gray-300"
                        />
                        <label htmlFor={`tecnico-${tecnico.id}`} className="text-sm cursor-pointer">
                          {tecnico.nombre}
                        </label>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="space-y-2 md:col-span-2">
                <Label>Etiquetas</Label>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2 p-4 border rounded-md">
                  {etiquetas.length === 0 ? (
                    <p className="text-sm text-muted-foreground col-span-3">No hay etiquetas disponibles</p>
                  ) : (
                    etiquetas.map((etiqueta) => (
                      <div key={etiqueta.id} className="flex items-center space-x-2">
                        <input
                          type="checkbox"
                          id={`etiqueta-${etiqueta.id}`}
                          checked={formData.etiquetas_seleccionadas.includes(etiqueta.id)}
                          onChange={() => toggleEtiqueta(etiqueta.id)}
                          className="h-4 w-4 rounded border-gray-300"
                        />
                        <label htmlFor={`etiqueta-${etiqueta.id}`} className="text-sm cursor-pointer flex items-center gap-2">
                          <div
                            className="w-3 h-3 rounded-full"
                            style={{ backgroundColor: etiqueta.color }}
                          />
                          {etiqueta.nombre}
                        </label>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-4">
              <Button type="button" variant="outline" onClick={() => navigate("/tickets")}>
                Cancelar
              </Button>
              <Button type="submit" disabled={loading}>
                {loading ? "Creando..." : "Crear Ticket"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>
    </div>
  );
};

export default NuevoTicket;
