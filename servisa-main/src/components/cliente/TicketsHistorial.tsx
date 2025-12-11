import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { History, FileDown, Send, CheckCircle2, Calendar, X } from "lucide-react";
import { Ticket } from "@/types/cliente";
import { exportarHistorial, enviarHistorialEmail } from "@/utils/cliente/exportUtils";

interface TicketsHistorialProps {
  historialCompleto: Ticket[];
  ticketsAbiertos: Ticket[];
  nombreCliente: string;
  clienteId?: string;
  tiempoTotalClienteMin?: number;
}

export const TicketsHistorial = ({
  historialCompleto,
  ticketsAbiertos,
  nombreCliente,
  clienteId,
  tiempoTotalClienteMin = 0,
}: TicketsHistorialProps) => {
  const navigate = useNavigate();
  const [showAllTickets, setShowAllTickets] = useState(false);
  const [fechaDesde, setFechaDesde] = useState<string>("");
  const [fechaHasta, setFechaHasta] = useState<string>("");

  const ticketsFiltrados = useMemo(() => {
    let filtrados = [...historialCompleto];

    if (fechaDesde || fechaHasta) {
      filtrados = filtrados.filter((ticket) => {
        const fechaCreacion = new Date(ticket.fecha_creacion);
        const desde = fechaDesde ? new Date(fechaDesde) : null;
        const hasta = fechaHasta ? new Date(fechaHasta + "T23:59:59") : null;

        if (desde && hasta) {
          return fechaCreacion >= desde && fechaCreacion <= hasta;
        } else if (desde) {
          return fechaCreacion >= desde;
        } else if (hasta) {
          return fechaCreacion <= hasta;
        }
        return true;
      });
    }

    return filtrados;
  }, [historialCompleto, fechaDesde, fechaHasta]);

  const ticketsAbiertosFiltrados = useMemo(() => {
    return ticketsFiltrados.filter((t) => t.estado === "activo");
  }, [ticketsFiltrados]);

  const tiempoTotalFiltrado = useMemo(() => {
    return ticketsFiltrados.reduce((total, ticket) => {
      return total + (ticket.tiempo_total_minutos || 0);
    }, 0);
  }, [ticketsFiltrados]);

  const handleExportar = () => {
    exportarHistorial(
      ticketsFiltrados,
      ticketsAbiertosFiltrados,
      nombreCliente,
      clienteId,
      tiempoTotalFiltrado,
      fechaDesde,
      fechaHasta
    );
  };

  const limpiarFiltros = () => {
    setFechaDesde("");
    setFechaHasta("");
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="h-5 w-5" />
            <CardTitle>Historial Completo de Tickets</CardTitle>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex flex-col items-end text-right">
              <span className="text-[11px] uppercase text-muted-foreground font-semibold tracking-wide">
                Tiempo total del cliente
              </span>
              <span className="text-lg font-bold text-primary leading-none">
                {Math.floor((tiempoTotalClienteMin || 0) / 60)}h {(tiempoTotalClienteMin || 0) % 60}m
              </span>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={handleExportar}>
                <FileDown className="h-4 w-4 mr-2" />
                Exportar PDF
              </Button>
              <Button size="sm" variant="outline" onClick={enviarHistorialEmail}>
                <Send className="h-4 w-4 mr-2" />
                Enviar Email
              </Button>
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {/* Filtros de fecha */}
        <div className="mb-4 p-4 border rounded-lg bg-muted/30">
          <div className="flex items-center gap-2 mb-3">
            <Calendar className="h-4 w-4 text-muted-foreground" />
            <Label className="text-sm font-semibold">Filtrar por rango de fechas</Label>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Fecha desde</Label>
              <Input
                type="date"
                value={fechaDesde}
                onChange={(e) => setFechaDesde(e.target.value)}
                className="h-9"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Fecha hasta</Label>
              <Input
                type="date"
                value={fechaHasta}
                onChange={(e) => setFechaHasta(e.target.value)}
                className="h-9"
              />
            </div>
            <div className="flex items-end">
              {(fechaDesde || fechaHasta) && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={limpiarFiltros}
                  className="w-full h-9"
                >
                  <X className="h-4 w-4 mr-2" />
                  Limpiar
                </Button>
              )}
            </div>
          </div>
          {(fechaDesde || fechaHasta) && (
            <p className="text-xs text-muted-foreground mt-2">
              Mostrando {ticketsFiltrados.length} de {historialCompleto.length} tickets
            </p>
          )}
        </div>

        {historialCompleto.length === 0 ? (
          <p className="text-muted-foreground text-center py-4">No hay tickets registrados</p>
        ) : ticketsFiltrados.length === 0 ? (
          <p className="text-muted-foreground text-center py-4">No hay tickets en el rango de fechas seleccionado</p>
        ) : (
          <>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {(showAllTickets ? ticketsFiltrados : ticketsFiltrados.slice(0, 10)).map((ticket) => (
                <div
                  key={ticket.id}
                  className="flex items-center justify-between p-3 border rounded-lg hover:bg-muted/50 cursor-pointer transition-colors"
                  onClick={() => navigate(`/tickets/${ticket.id}`)}
                >
                  <div className="flex-1">
                    <p className="font-medium">
                      #{ticket.numero} - {ticket.titulo}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {new Date(ticket.fecha_creacion).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {ticket.estado === "activo" ? (
                      <Badge variant="default">Activo</Badge>
                    ) : (
                      <Badge variant="secondary" className="bg-green-100 text-green-800">
                        <CheckCircle2 className="h-3 w-3 mr-1" />
                        Finalizado
                      </Badge>
                    )}
                  </div>
                </div>
              ))}
            </div>
            {ticketsFiltrados.length > 10 && (
              <div className="mt-4 text-center">
                <Button variant="outline" onClick={() => setShowAllTickets(!showAllTickets)}>
                  {showAllTickets ? "Mostrar menos" : `Mostrar todos (${ticketsFiltrados.length})`}
                </Button>
              </div>
            )}
            <div className="mt-4 pt-4 border-t">
              <div className="grid grid-cols-3 gap-4 text-center">
                <div>
                  <p className="text-2xl font-bold text-blue-600">{ticketsAbiertosFiltrados.length}</p>
                  <p className="text-sm text-muted-foreground">Abiertos</p>
                </div>
                <div>
                  <p className="text-2xl font-bold text-green-600">
                    {ticketsFiltrados.filter((t) => t.estado === "finalizado").length}
                  </p>
                  <p className="text-sm text-muted-foreground">Finalizados</p>
                </div>
                <div>
                  <p className="text-2xl font-bold">{ticketsFiltrados.length}</p>
                  <p className="text-sm text-muted-foreground">Total</p>
                </div>
              </div>
              <div className="mt-4 p-4 bg-muted/60 rounded-lg border text-center">
                <p className="text-xs uppercase font-semibold text-muted-foreground tracking-wide">
                  Tiempo total {fechaDesde || fechaHasta ? "del período" : "del cliente"}
                </p>
                <p className="text-3xl font-bold text-primary mt-1">
                  {Math.floor((tiempoTotalFiltrado || 0) / 60)}h {(tiempoTotalFiltrado || 0) % 60}m
                </p>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
};
