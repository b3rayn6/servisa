import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, Download, FileDown } from "lucide-react";
import { toast } from "sonner";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

interface Equipo {
  id: string;
  cliente_id: string;
  tipo: string;
  marca: string | null;
  modelo: string | null;
  tpv: string | null;
  wind: string | null;
  impresora: string | null;
  software: string | null;
  tbai: string | null;
  c_inteligente: string | null;
  numero_serie: string | null;
  clientes?: {
    nombre: string;
    telefono: string | null;
    email: string | null;
    direccion: string | null;
  };
}

export const BuscadorEquipos = () => {
  const [equipos, setEquipos] = useState<Equipo[]>([]);
  const [equiposFiltrados, setEquiposFiltrados] = useState<Equipo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filtros, setFiltros] = useState({
    tipo_windows: "",
    tipo_tpv: "",
    cash_guard: "",
    cashlogy: "",
    impresora_software: "",
    tbai: "",
    verifactu: "",
  });

  useEffect(() => {
    // Cargar equipos de forma segura
    loadEquipos().catch((err) => {
      console.error("Error en loadEquipos:", err);
      setError("Error al cargar equipos");
    });
  }, []);

  useEffect(() => {
    try {
      aplicarFiltros();
    } catch (err) {
      console.error("Error aplicando filtros:", err);
      setError("Error al aplicar filtros");
    }
  }, [filtros, equipos]);

  const loadEquipos = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from("equipos")
        .select(`
          *,
          clientes (
            nombre,
            telefono,
            email,
            direccion
          )
        `)
        .order("created_at", { ascending: false });

      if (error) {
        console.error("Error cargando equipos:", error);
        setError("No se pudieron cargar los equipos");
        setEquipos([]);
        setEquiposFiltrados([]);
        return;
      }
      setEquipos(data || []);
      setEquiposFiltrados(data || []);
    } catch (error: any) {
      console.error("Error cargando equipos:", error);
      // Silenciar errores para no romper la página
      setEquipos([]);
      setEquiposFiltrados([]);
    } finally {
      setLoading(false);
    }
  };

  const aplicarFiltros = () => {
    if (!equipos || equipos.length === 0) {
      setEquiposFiltrados([]);
      return;
    }
    let filtrados = [...equipos];

    if (filtros.tipo_windows) {
      filtrados = filtrados.filter((e) =>
        e.wind?.toLowerCase().includes(filtros.tipo_windows.toLowerCase())
      );
    }

    if (filtros.tipo_tpv) {
      filtrados = filtrados.filter((e) =>
        e.tpv?.toLowerCase().includes(filtros.tipo_tpv.toLowerCase())
      );
    }

    if (filtros.cash_guard === "si") {
      filtrados = filtrados.filter((e) =>
        e.tipo?.toLowerCase().includes("cash guard") ||
        e.tipo?.toLowerCase().includes("cashguard")
      );
    } else if (filtros.cash_guard === "no") {
      filtrados = filtrados.filter((e) =>
        !e.tipo?.toLowerCase().includes("cash guard") &&
        !e.tipo?.toLowerCase().includes("cashguard")
      );
    }

    if (filtros.cashlogy === "si") {
      filtrados = filtrados.filter((e) =>
        (e as any).numero_serie_cashlogy ||
        e.tipo?.toLowerCase().includes("cashlogy")
      );
    } else if (filtros.cashlogy === "no") {
      filtrados = filtrados.filter((e) =>
        !(e as any).numero_serie_cashlogy &&
        !e.tipo?.toLowerCase().includes("cashlogy")
      );
    }

    if (filtros.impresora_software) {
      filtrados = filtrados.filter((e) =>
        e.impresora?.toLowerCase().includes(filtros.impresora_software.toLowerCase()) ||
        e.software?.toLowerCase().includes(filtros.impresora_software.toLowerCase())
      );
    }

    if (filtros.tbai) {
      filtrados = filtrados.filter((e) =>
        e.tbai?.toLowerCase().includes(filtros.tbai.toLowerCase())
      );
    }

    if (filtros.verifactu === "si") {
      filtrados = filtrados.filter((e) =>
        e.software?.toLowerCase().includes("verifactu") ||
        e.tipo?.toLowerCase().includes("verifactu")
      );
    } else if (filtros.verifactu === "no") {
      filtrados = filtrados.filter((e) =>
        !e.software?.toLowerCase().includes("verifactu") &&
        !e.tipo?.toLowerCase().includes("verifactu")
      );
    }

    setEquiposFiltrados(filtrados);
  };

  const limpiarFiltros = () => {
    setFiltros({
      tipo_windows: "",
      tipo_tpv: "",
      cash_guard: "",
      cashlogy: "",
      impresora_software: "",
      tbai: "",
      verifactu: "",
    });
  };

  const exportarAPDF = () => {
    try {
      if (!equiposFiltrados || equiposFiltrados.length === 0) {
        toast.error("No hay equipos para exportar");
        return;
      }

      const doc = new jsPDF();
    
    // Título
    doc.setFontSize(18);
    doc.text("Búsqueda de Equipos", 14, 20);
    
    // Fecha
    doc.setFontSize(10);
    doc.text(`Fecha: ${new Date().toLocaleDateString('es-ES')}`, 14, 30);
    
    // Filtros aplicados
    const filtrosAplicados = Object.entries(filtros)
      .filter(([_, value]) => value)
      .map(([key, value]) => `${key}: ${value}`)
      .join(", ");
    
    if (filtrosAplicados) {
      doc.text(`Filtros: ${filtrosAplicados}`, 14, 36);
    }
    
    doc.text(`Total equipos encontrados: ${equiposFiltrados.length}`, 14, 42);

    // Tabla de equipos
    const tableData = equiposFiltrados.map((equipo) => [
      equipo.clientes?.nombre || "Sin cliente",
      equipo.tipo || "-",
      equipo.tpv || "-",
      equipo.wind || "-",
      equipo.impresora || "-",
      equipo.software || "-",
      equipo.tbai || "-",
      equipo.marca || "-",
      equipo.modelo || "-",
      equipo.numero_serie || "-",
    ]);

    autoTable(doc, {
      startY: 48,
      head: [
        [
          "Cliente",
          "Tipo",
          "TPV",
          "Windows",
          "Impresora",
          "Software",
          "TBai",
          "Marca",
          "Modelo",
          "Nº Serie",
        ],
      ],
      body: tableData,
      styles: { fontSize: 8 },
      headStyles: { fillColor: [66, 139, 202] },
      alternateRowStyles: { fillColor: [245, 245, 245] },
    });

      doc.save(`busqueda-equipos-${new Date().toISOString().split('T')[0]}.pdf`);
      toast.success("PDF exportado correctamente");
    } catch (error) {
      console.error("Error exportando PDF:", error);
      toast.error("Error al exportar el PDF");
    }
  };

  return (
    <Card className="border-2 shadow-sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Search className="h-5 w-5 text-primary" />
          Buscador de Equipos
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="space-y-2">
            <Label>Tipo de Windows</Label>
            <Input
              value={filtros.tipo_windows}
              onChange={(e) => setFiltros({ ...filtros, tipo_windows: e.target.value })}
              placeholder="Buscar por Windows..."
            />
          </div>

          <div className="space-y-2">
            <Label>Tipo de TPV</Label>
            <Input
              value={filtros.tipo_tpv}
              onChange={(e) => setFiltros({ ...filtros, tipo_tpv: e.target.value })}
              placeholder="Buscar por TPV..."
            />
          </div>

          <div className="space-y-2">
            <Label>Cash Guard</Label>
            <Select
              value={filtros.cash_guard}
              onValueChange={(value) => setFiltros({ ...filtros, cash_guard: value })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">Todos</SelectItem>
                <SelectItem value="si">Sí</SelectItem>
                <SelectItem value="no">No</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Cashlogy</Label>
            <Select
              value={filtros.cashlogy}
              onValueChange={(value) => setFiltros({ ...filtros, cashlogy: value })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">Todos</SelectItem>
                <SelectItem value="si">Sí</SelectItem>
                <SelectItem value="no">No</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Impresora / Software</Label>
            <Input
              value={filtros.impresora_software}
              onChange={(e) => setFiltros({ ...filtros, impresora_software: e.target.value })}
              placeholder="Buscar por impresora/software..."
            />
          </div>

          <div className="space-y-2">
            <Label>TBai</Label>
            <Input
              value={filtros.tbai}
              onChange={(e) => setFiltros({ ...filtros, tbai: e.target.value })}
              placeholder="Buscar por TBai..."
            />
          </div>

          <div className="space-y-2">
            <Label>Verifactu</Label>
            <Select
              value={filtros.verifactu}
              onValueChange={(value) => setFiltros({ ...filtros, verifactu: value })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">Todos</SelectItem>
                <SelectItem value="si">Sí</SelectItem>
                <SelectItem value="no">No</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex items-center justify-between pt-4 border-t">
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={limpiarFiltros}>
              Limpiar Filtros
            </Button>
            <span className="text-sm text-muted-foreground">
              {equiposFiltrados.length} equipo(s) encontrado(s)
            </span>
          </div>
          <Button onClick={exportarAPDF} disabled={equiposFiltrados.length === 0}>
            <FileDown className="h-4 w-4 mr-2" />
            Exportar a PDF
          </Button>
        </div>

        {error ? (
          <div className="text-center py-8">
            <p className="text-sm text-muted-foreground">{error}</p>
          </div>
        ) : loading ? (
          <div className="text-center py-8">
            <p className="text-muted-foreground">Cargando equipos...</p>
          </div>
        ) : equiposFiltrados.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-muted-foreground">No se encontraron equipos con los filtros aplicados</p>
          </div>
        ) : (
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {equiposFiltrados.map((equipo) => (
              <Card key={equipo.id} className="p-3">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm">
                  <div>
                    <span className="font-semibold">Cliente:</span> {equipo.clientes?.nombre || "Sin cliente"}
                  </div>
                  <div>
                    <span className="font-semibold">Tipo:</span> {equipo.tipo || "-"}
                  </div>
                  <div>
                    <span className="font-semibold">TPV:</span> {equipo.tpv || "-"}
                  </div>
                  <div>
                    <span className="font-semibold">Windows:</span> {equipo.wind || "-"}
                  </div>
                  {equipo.impresora && (
                    <div>
                      <span className="font-semibold">Impresora:</span> {equipo.impresora}
                    </div>
                  )}
                  {equipo.software && (
                    <div>
                      <span className="font-semibold">Software:</span> {equipo.software}
                    </div>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

