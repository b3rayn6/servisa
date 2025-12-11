import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { toast } from "sonner";
import { logExport } from "@/lib/auditLog";
import { Ticket } from "@/types/cliente";

export const exportarHistorial = async (
  historialCompleto: Ticket[],
  ticketsAbiertos: Ticket[],
  nombreCliente: string,
  clienteId?: string,
  tiempoTotalClienteMin?: number,
  fechaDesde?: string,
  fechaHasta?: string
) => {
  try {
    const doc = new jsPDF();

    const formatMinutes = (min: number) => `${Math.floor(min / 60)}h ${min % 60}m`;

    // Cargar logo y colocarlo en la cabecera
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
          const margin = 14;
          const x = pageWidth - logoWidth - margin;
          const y = 10;
          doc.addImage(base64data, "PNG", x, y, logoWidth, logoHeight);
          resolve(null);
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    } catch (logoError) {
      console.error("Error cargando logo:", logoError);
      // Continuar sin logo si hay error
    }

    // Título
    doc.setFontSize(16);
    doc.text(`Historial de Tickets - ${nombreCliente}`, 14, 15);

    // Fecha del reporte
    doc.setFontSize(10);
    let yPos = 22;
    doc.text(`Fecha: ${new Date().toLocaleDateString()}`, 14, yPos);
    
    // Rango de fechas si está filtrado
    if (fechaDesde || fechaHasta) {
      yPos += 6;
      let rangoTexto = "Período: ";
      if (fechaDesde && fechaHasta) {
        rangoTexto += `${new Date(fechaDesde).toLocaleDateString()} - ${new Date(fechaHasta).toLocaleDateString()}`;
      } else if (fechaDesde) {
        rangoTexto += `Desde ${new Date(fechaDesde).toLocaleDateString()}`;
      } else if (fechaHasta) {
        rangoTexto += `Hasta ${new Date(fechaHasta).toLocaleDateString()}`;
      }
      doc.text(rangoTexto, 14, yPos);
    }

    // Preparar datos para la tabla
    const tableData = historialCompleto.map((t) => [
      `#${t.numero}`,
      t.titulo,
      t.estado === 'activo' ? 'Activo' : 'Finalizado',
      new Date(t.fecha_creacion).toLocaleDateString(),
      formatMinutes(t.tiempo_total_minutos || 0),
    ]);

    const totalTiempoAvisos = historialCompleto
      .filter((t) => t.estado !== "eliminado")
      .reduce((sum, t) => sum + (t.tiempo_total_minutos || 0), 0);

    const totalTiempoAvisosActivos = ticketsAbiertos
      .filter((t) => t.estado !== "eliminado")
      .reduce((sum, t) => sum + (t.tiempo_total_minutos || 0), 0);

    // Crear tabla
    const startY = fechaDesde || fechaHasta ? 34 : 28;
    autoTable(doc, {
      startY: startY,
      head: [["Número", "Título", "Estado", "Fecha Creación", "Tiempo Total"]],
      body: tableData,
      theme: 'grid',
      headStyles: { fillColor: [41, 128, 185] },
      styles: { fontSize: 10 },
      columnStyles: {
        0: { cellWidth: 25 },
        1: { cellWidth: 60 },
        2: { cellWidth: 35 },
        3: { cellWidth: 35 },
        4: { cellWidth: 30 },
      },
    });

    // Resumen al final
    const finalY = (doc as any).lastAutoTable.finalY || 28;
    doc.setFontSize(12);
    doc.text("Resumen", 14, finalY + 10);
    doc.setFontSize(10);
    doc.text(`Total de tickets: ${historialCompleto.length}`, 14, finalY + 17);
    doc.text(`Tickets abiertos: ${ticketsAbiertos.length}`, 14, finalY + 24);
    doc.text(`Tickets finalizados: ${historialCompleto.filter((t) => t.estado === "finalizado").length}`, 14, finalY + 31);
    if (typeof tiempoTotalClienteMin === "number") {
      doc.text(`Tiempo total del cliente: ${formatMinutes(tiempoTotalClienteMin)}`, 14, finalY + 38);
    }
    doc.text(`Tiempo total avisos: ${formatMinutes(totalTiempoAvisos)}`, 14, finalY + 45);
    doc.text(`Tiempo avisos abiertos: ${formatMinutes(totalTiempoAvisosActivos)}`, 14, finalY + 52);

    // Guardar PDF
    doc.save(`historial-tickets-${nombreCliente.toLowerCase().replace(/\s+/g, '-')}.pdf`);

    // Registrar exportación en auditoría
    if (clienteId) {
      await logExport("tickets", `Exportación PDF de historial completo de tickets del cliente ${nombreCliente}`);
    }

    toast.success("Historial exportado en PDF");
  } catch (error) {
    console.error("Error exportando PDF:", error);
    toast.error("Error al exportar el historial");
  }
};

export const descargarLogo = async (logoUrl: string, nombreCliente: string) => {
  try {
    const response = await fetch(logoUrl);
    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const extension = logoUrl.split('.').pop()?.split('?')[0] || 'png';
    a.download = `logo-${nombreCliente.toLowerCase().replace(/\s+/g, '-')}.${extension}`;
    document.body.appendChild(a);
    a.click();

    // Cleanup con timeout para asegurar que la descarga se complete
    setTimeout(() => {
      window.URL.revokeObjectURL(url);
      if (a.parentNode) {
        document.body.removeChild(a);
      }
    }, 100);

    toast.success("Logo descargado");
  } catch (error) {
    console.error("Error descargando logo:", error);
    toast.error("Error al descargar el logo");
  }
};

export const enviarHistorialEmail = async () => {
  // Aquí implementarías el envío por email
  toast.info("Función de envío por email próximamente");
};
