import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FileText, Upload, Download, Trash2, Plus } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

interface Archivo {
  id: string;
  nombre: string;
  url: string;
  fecha_subida: string;
  tamaño: number;
}

interface ArchivosSectionProps {
  clienteId: string;
}

export const ArchivosSection = ({ clienteId }: ArchivosSectionProps) => {
  const [archivos, setArchivos] = useState<Archivo[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [archivoSeleccionado, setArchivoSeleccionado] = useState<File | null>(null);

  useEffect(() => {
    loadArchivos();
  }, [clienteId]);

  const loadArchivos = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase.storage
        .from("client-documents")
        .list(`clientes/${clienteId}`, {
          limit: 100,
          offset: 0,
          sortBy: { column: "created_at", order: "desc" },
        });

      if (error) {
        // Si el bucket no existe o hay error, continuar sin archivos
        if (error.message.includes("not found")) {
          setArchivos([]);
          return;
        }
        throw error;
      }

      const archivosList: Archivo[] = (data || []).map((file) => ({
        id: file.id || file.name,
        nombre: file.name,
        url: "",
        fecha_subida: file.created_at || new Date().toISOString(),
        tamaño: file.metadata?.size || 0,
      }));

      // Obtener URLs públicas
      const archivosConUrl = await Promise.all(
        archivosList.map(async (archivo) => {
          const { data: urlData } = supabase.storage
            .from("client-documents")
            .getPublicUrl(`clientes/${clienteId}/${archivo.nombre}`);

          return {
            ...archivo,
            url: urlData.publicUrl,
          };
        })
      );

      setArchivos(archivosConUrl);
    } catch (error) {
      console.error("Error cargando archivos:", error);
      setArchivos([]);
    } finally {
      setLoading(false);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        toast.error("El archivo no puede superar los 10MB");
        return;
      }
      setArchivoSeleccionado(file);
    }
  };

  const uploadArchivo = async () => {
    if (!archivoSeleccionado) {
      toast.error("Selecciona un archivo");
      return;
    }

    try {
      setUploading(true);
      const fileExt = archivoSeleccionado.name.split(".").pop();
      const fileName = `${Date.now()}-${archivoSeleccionado.name}`;
      const filePath = `clientes/${clienteId}/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from("client-documents")
        .upload(filePath, archivoSeleccionado);

      if (uploadError) {
        // Si el bucket no existe, intentar crear uno temporal
        if (uploadError.message.includes("not found")) {
          toast.error("El sistema de documentos no está configurado. Contacta al administrador.");
          return;
        }
        throw uploadError;
      }

      toast.success("Archivo subido correctamente");
      setDialogOpen(false);
      setArchivoSeleccionado(null);
      loadArchivos();
    } catch (error: any) {
      console.error("Error subiendo archivo:", error);
      toast.error(error.message || "Error al subir el archivo");
    } finally {
      setUploading(false);
    }
  };

  const descargarArchivo = async (archivo: Archivo) => {
    try {
      const { data, error } = await supabase.storage
        .from("client-documents")
        .download(`clientes/${clienteId}/${archivo.nombre}`);

      if (error) throw error;

      const url = window.URL.createObjectURL(data);
      const a = document.createElement("a");
      a.href = url;
      a.download = archivo.nombre;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      toast.success("Archivo descargado");
    } catch (error) {
      console.error("Error descargando archivo:", error);
      toast.error("Error al descargar el archivo");
    }
  };

  const eliminarArchivo = async (archivo: Archivo) => {
    if (!confirm(`¿Estás seguro de eliminar ${archivo.nombre}?`)) {
      return;
    }

    try {
      const { error } = await supabase.storage
        .from("client-documents")
        .remove([`clientes/${clienteId}/${archivo.nombre}`]);

      if (error) throw error;

      toast.success("Archivo eliminado");
      loadArchivos();
    } catch (error) {
      console.error("Error eliminando archivo:", error);
      toast.error("Error al eliminar el archivo");
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + " " + sizes[i];
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold flex items-center gap-2">
          <FileText className="h-5 w-5 text-primary" />
          Archivos del Cliente
        </h3>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button size="sm">
              <Plus className="h-4 w-4 mr-2" />
              Subir Archivo
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Subir Archivo PDF</DialogTitle>
              <DialogDescription>
                Selecciona un archivo para subir (máximo 10MB)
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Archivo</Label>
                <Input
                  type="file"
                  accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
                  onChange={handleFileSelect}
                />
                {archivoSeleccionado && (
                  <p className="text-sm text-muted-foreground">
                    {archivoSeleccionado.name} ({(archivoSeleccionado.size / 1024 / 1024).toFixed(2)} MB)
                  </p>
                )}
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setDialogOpen(false)}>
                  Cancelar
                </Button>
                <Button onClick={uploadArchivo} disabled={!archivoSeleccionado || uploading}>
                  {uploading ? "Subiendo..." : "Subir"}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {loading ? (
        <div className="text-center py-8">
          <p className="text-muted-foreground">Cargando archivos...</p>
        </div>
      ) : archivos.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <FileText className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
            <p className="text-muted-foreground">No hay archivos subidos</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {archivos.map((archivo) => (
            <Card key={archivo.id} className="p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <FileText className="h-8 w-8 text-primary flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">{archivo.nombre}</p>
                    <p className="text-sm text-muted-foreground">
                      {new Date(archivo.fecha_subida).toLocaleDateString()} • {formatFileSize(archivo.tamaño)}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => descargarArchivo(archivo)}
                  >
                    <Download className="h-4 w-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => eliminarArchivo(archivo)}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

