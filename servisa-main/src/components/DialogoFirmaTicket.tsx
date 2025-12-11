import { useState, useRef, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Mail, MessageCircle, Download } from "lucide-react";
import SignatureCanvas from "react-signature-canvas";
import { Card } from "@/components/ui/card";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

interface DialogoFirmaTicketProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ticket: any;
  cliente: any;
  materiales?: { nombre: string; cantidad: number; precio_unitario: number }[];
}

export const DialogoFirmaTicket = ({
  open,
  onOpenChange,
  ticket,
  cliente,
  materiales = [],
}: DialogoFirmaTicketProps) => {
  const [loading, setLoading] = useState(false);
  const [modoEdicion, setModoEdicion] = useState(false);
  const sigCanvas = useRef<any>(null);

  const limpiarFirma = () => {
    sigCanvas.current?.clear();
  };

  const habilitarEdicion = () => {
    setModoEdicion(true);
    // Limpiar el canvas para permitir una nueva firma
    setTimeout(() => {
      sigCanvas.current?.clear();
    }, 100);
  };

  // Resetear el modo de edición cuando se abre el diálogo
  useEffect(() => {
    if (open) {
      setModoEdicion(false);
    }
  }, [open]);

  const guardarFirma = async () => {
    if (sigCanvas.current?.isEmpty()) {
      toast.error("Por favor firma antes de guardar");
      return;
    }

    setLoading(true);
    try {
      const firmaDataUrl = sigCanvas.current?.toDataURL();

      const { error } = await supabase
        .from("tickets")
        .update({
          firma_cliente: firmaDataUrl,
          fecha_firma: new Date().toISOString(),
        })
        .eq("id", ticket.id);

      if (error) throw error;

      toast.success("Firma guardada correctamente");
      setModoEdicion(false);
      onOpenChange(false);
      // Recargar la página para mostrar la firma actualizada
      window.location.reload();
    } catch (error) {
      console.error("Error al guardar firma:", error);
      toast.error("Error al guardar la firma");
    } finally {
      setLoading(false);
    }
  };

  const enviarPorWhatsApp = () => {
    if (!cliente?.telefono) {
      toast.error("El cliente no tiene un número de teléfono registrado");
      return;
    }

    const mensaje = `
Ticket #${ticket.numero} - ${ticket.titulo}

Estado: Finalizado
Solución: ${ticket.solucion || "Sin especificar"}

Gracias por su confianza.
    `.trim();

    const url = `https://wa.me/${cliente.telefono.replace(/\D/g, "")}?text=${encodeURIComponent(mensaje)}`;
    window.open(url, "_blank");
    toast.success("Abriendo WhatsApp...");
  };

  const enviarPorEmail = () => {
    if (!cliente?.email) {
      toast.error("El cliente no tiene un email registrado");
      return;
    }

    const asunto = `Ticket #${ticket.numero} - Finalizado`;
    const cuerpo = `
Estimado/a cliente,

Le informamos que el ticket #${ticket.numero} - ${ticket.titulo} ha sido finalizado.

Solución aplicada:
${ticket.solucion || "Sin especificar"}

Gracias por su confianza.

Saludos cordiales.
    `.trim();

    window.location.href = `mailto:${cliente.email}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`;
    toast.success("Abriendo cliente de correo...");
  };

  const descargarPDF = async () => {
    try {
      const doc = new jsPDF();
      const margin = 14;

      const formatMinutes = (min: number) => `${Math.floor((min || 0) / 60)}h ${(min || 0) % 60}m`;

      // Logo superior derecha
      try {
        const response = await fetch("/logo.png");
        const blob = await response.blob();
        const reader = new FileReader();
        await new Promise((resolve, reject) => {
          reader.onloadend = () => {
            const base64data = reader.result as string;
            const pageWidth = doc.internal.pageSize.getWidth();
            const logoWidth = 30;
            const logoHeight = 15;
            doc.addImage(base64data, "PNG", pageWidth - logoWidth - margin, margin, logoWidth, logoHeight);
            resolve(null);
          };
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
      } catch (e) {
        console.warn("No se pudo cargar el logo", e);
      }

      doc.setFontSize(16);
      doc.text(`Ticket #${ticket.numero} - ${ticket.titulo}`, margin, 18);
      doc.setFontSize(10);
      doc.text(`Cliente: ${cliente?.nombre || "Sin cliente"}`, margin, 25);
      doc.text(`Fecha de cierre: ${ticket.fecha_finalizacion ? new Date(ticket.fecha_finalizacion).toLocaleString() : "N/A"}`, margin, 31);
      doc.text(`Estado: Finalizado`, margin, 37);
      doc.text(`Tiempo total: ${formatMinutes(ticket.tiempo_total_minutos)}`, margin, 43);

      // Solución
      doc.setFontSize(12);
      doc.text("Solución aplicada", margin, 52);
      doc.setFontSize(10);
      const solucion = ticket.solucion || "Sin especificar";
      const solucionLines = doc.splitTextToSize(solucion, 180);
      doc.text(solucionLines, margin, 58);

      let currentY = 58 + solucionLines.length * 6;

      // Materiales
      if (materiales.length > 0) {
        currentY += 6;
        doc.setFontSize(12);
        doc.text("Material utilizado", margin, currentY);
        currentY += 6;
        const tableData = materiales.map((m) => [
          m.nombre,
          m.cantidad.toString(),
          `${m.precio_unitario.toFixed(2)}€`,
          `${(m.cantidad * m.precio_unitario).toFixed(2)}€`,
        ]);
        autoTable(doc, {
          startY: currentY,
          head: [["Nombre", "Cantidad", "Precio U.", "Total"]],
          body: tableData,
          styles: { fontSize: 9 },
          headStyles: { fillColor: [41, 128, 185] },
        });
        currentY = (doc as any).lastAutoTable.finalY + 6;
      }

      // Firma
      if (ticket.firma_cliente) {
        doc.setFontSize(12);
        doc.text("Firma del cliente", margin, currentY);
        currentY += 4;
        const firmaWidth = 60;
        const firmaHeight = 30;
        doc.addImage(ticket.firma_cliente, "PNG", margin, currentY, firmaWidth, firmaHeight);
        currentY += firmaHeight + 10;
        doc.setFontSize(10);
        doc.text(
          `Firmado el: ${ticket.fecha_firma ? new Date(ticket.fecha_firma).toLocaleString() : "Fecha no disponible"}`,
          margin,
          currentY,
        );
      }

      doc.save(`ticket-${ticket.numero}.pdf`);
      toast.success("PDF descargado");
    } catch (error) {
      console.error("Error generando PDF:", error);
      toast.error("No se pudo generar el PDF");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Firma del Cliente</DialogTitle>
          <DialogDescription>
            El cliente puede firmar el ticket y enviarlo por WhatsApp o Email
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {/* Información del ticket */}
          <Card className="p-4 bg-muted/50">
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="font-semibold">Ticket:</span>
                <span>#{ticket.numero} - {ticket.titulo}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold">Cliente:</span>
                <span>{cliente?.nombre || "Sin cliente"}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold">Estado:</span>
                <span className="text-green-600 font-semibold">Finalizado</span>
              </div>
            </div>
          </Card>

          {/* Solución */}
          {ticket.solucion && (
            <div className="space-y-2">
              <h4 className="font-semibold text-sm">Solución aplicada:</h4>
              <Card className="p-4 bg-muted/30">
                <p className="text-sm whitespace-pre-wrap">{ticket.solucion}</p>
              </Card>
            </div>
          )}

          {/* Canvas de firma o firma guardada */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="font-semibold text-sm">Firma del cliente:</h4>
              {(!ticket.firma_cliente || modoEdicion) && (
                <Button variant="outline" size="sm" onClick={limpiarFirma}>
                  Limpiar
                </Button>
              )}
            </div>
            <Card className="p-2 bg-white">
              {ticket.firma_cliente && !modoEdicion ? (
                <div className="relative w-full">
                  <img
                    src={ticket.firma_cliente}
                    alt="Firma del cliente"
                    className="w-full h-[200px] object-contain border border-border rounded"
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={habilitarEdicion}
                    className="mt-2 w-full"
                  >
                    Editar Firma
                  </Button>
                </div>
              ) : (
                <SignatureCanvas
                  ref={sigCanvas}
                  canvasProps={{
                    className: "w-full h-[200px] border border-border rounded",
                  }}
                  backgroundColor="white"
                />
              )}
            </Card>
          </div>

          {/* Botones de acción */}
          <div className="space-y-3">
            {(!ticket.firma_cliente || modoEdicion) && (
              <Button onClick={guardarFirma} disabled={loading} className="w-full">
                {loading ? "Guardando..." : "Guardar Firma"}
              </Button>
            )}

            <div className="grid grid-cols-3 gap-2">
              <Button variant="outline" onClick={enviarPorWhatsApp} disabled={!cliente?.telefono}>
                <MessageCircle className="h-4 w-4 mr-2" />
                WhatsApp
              </Button>
              <Button variant="outline" onClick={enviarPorEmail} disabled={!cliente?.email}>
                <Mail className="h-4 w-4 mr-2" />
                Email
              </Button>
              <Button variant="outline" onClick={descargarPDF}>
                <Download className="h-4 w-4 mr-2" />
                Descargar
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
