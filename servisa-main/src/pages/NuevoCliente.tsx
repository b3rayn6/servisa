import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Upload, X, ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { logCreate } from "@/lib/auditLog";

const NuevoCliente = () => {
  const navigate = useNavigate();
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string>("");
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [formData, setFormData] = useState({
    nombre: "",
    logo_url: "",
    persona_contacto: "",
    telefono: "",
    email: "",
    nombre_fiscal: "",
    cif: "",
    nombre_encargado: "",
    telefono_encargado: "",
    direccion: "",
    codigo_postal: "",
    poblacion: "",
    provincia: "",
    activo: true,
    fecha_alta_cliente: new Date().toISOString().split('T')[0],
    selector_fiscal: "",
    informacion_destacada: "",
    notas_especiales: "",
    notas_adicionales: "",
    nombre_asesoria: "",
    telefono_asesoria: "",
    persona_contacto_asesoria: "",
    r_iva: "",
    epigrafe: "",
    tiene_contrato_mantenimiento: false,
    tipo_contrato: "",
    fecha_alta_contrato: "",
    fecha_caducidad_contrato: "",
  });

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        toast.error('Por favor selecciona un archivo de imagen');
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        toast.error('El archivo no puede superar los 5MB');
        return;
      }
      setLogoFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setLogoPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const clearLogo = () => {
    setLogoFile(null);
    setLogoPreview('');
    setFormData({ ...formData, logo_url: '' });
  };

  const uploadLogoToSupabase = async (file: File): Promise<string | null> => {
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${Math.random().toString(36).substring(2)}-${Date.now()}.${fileExt}`;
      const filePath = `logos/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('client-logos')
        .upload(filePath, file);

      if (uploadError) {
        console.error('Error uploading logo:', uploadError);
        return null;
      }

      const { data: { publicUrl } } = supabase.storage
        .from('client-logos')
        .getPublicUrl(filePath);

      return publicUrl;
    } catch (error) {
      console.error('Error in uploadLogoToSupabase:', error);
      return null;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadingLogo(true);

    try {
      let logoUrl = formData.logo_url;

      // Si hay un archivo de logo, subirlo primero
      if (logoFile) {
        const uploadedUrl = await uploadLogoToSupabase(logoFile);
        if (uploadedUrl) {
          logoUrl = uploadedUrl;
        } else {
          toast.error("Error al subir el logo, pero continuaremos sin él");
        }
      }

      // Convertir strings vacíos a null para campos de fecha
      const clienteData = {
        ...formData,
        logo_url: logoUrl,
        fecha_alta_cliente: formData.fecha_alta_cliente || null,
        fecha_alta_contrato: formData.fecha_alta_contrato || null,
        fecha_caducidad_contrato: formData.fecha_caducidad_contrato || null,
      };

      const { data: nuevoCliente, error } = await supabase
        .from("clientes")
        .insert([clienteData])
        .select()
        .single();

      if (error) throw error;

      // Registrar creación en auditoría
      if (nuevoCliente) {
        await logCreate("clientes", nuevoCliente.id, clienteData);
      }

      toast.success("Cliente creado exitosamente");
      // Pequeño delay para permitir que el toast se renderice antes de navegar
      setTimeout(() => {
        navigate("/clientes");
      }, 100);
    } catch (error: any) {
      console.error("Error creando cliente:", error);
      toast.error(error.message || "Error al crear cliente");
    } finally {
      setUploadingLogo(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="outline" size="icon" onClick={() => navigate("/clientes")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-3xl font-bold">Nuevo Cliente</h1>
            <p className="text-muted-foreground">Completa los datos del cliente. Los campos con * son obligatorios.</p>
          </div>
        </div>
        <Button variant="outline" onClick={() => navigate("/clientes")}>
          Cancelar
        </Button>
      </div>

      {/* Formulario */}
      <Card>
        <CardContent className="pt-6">
          <form onSubmit={handleSubmit} className="space-y-6">
            <Tabs defaultValue="empresa" className="w-full">
              <TabsList className="grid w-full grid-cols-9 text-xs">
                <TabsTrigger value="empresa">Empresa</TabsTrigger>
                <TabsTrigger value="contactos">Contactos</TabsTrigger>
                <TabsTrigger value="ubicacion">Ubicación</TabsTrigger>
                <TabsTrigger value="fiscal">Fiscal</TabsTrigger>
                <TabsTrigger value="asesoria">Asesoría</TabsTrigger>
                <TabsTrigger value="equipos">Equipos</TabsTrigger>
                <TabsTrigger value="archivos">Archivos PDF</TabsTrigger>
                <TabsTrigger value="notas">Notas</TabsTrigger>
                <TabsTrigger value="contrato">Contrato</TabsTrigger>
              </TabsList>

              {/* Tab: Empresa */}
              <TabsContent value="empresa" className="space-y-6 mt-6">
                <div className="space-y-4">
                  <h3 className="text-lg font-semibold">Datos de la Empresa</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2 col-span-2">
                      <Label>Logo de la Empresa</Label>
                      <div className="space-y-3">
                        <div className="flex flex-col items-center justify-center border-2 border-dashed rounded-lg p-6 hover:border-primary transition-colors">
                          {logoPreview ? (
                            <div className="relative w-full">
                              <img
                                src={logoPreview}
                                alt="Vista previa"
                                className="max-h-32 mx-auto object-contain rounded"
                              />
                              <Button
                                type="button"
                                variant="destructive"
                                size="icon"
                                className="absolute top-0 right-0"
                                onClick={clearLogo}
                              >
                                <X className="h-4 w-4" />
                              </Button>
                              <p className="text-xs text-center text-muted-foreground mt-2">
                                {logoFile?.name}
                              </p>
                            </div>
                          ) : (
                            <label htmlFor="logo-upload" className="cursor-pointer flex flex-col items-center">
                              <Upload className="h-10 w-10 text-muted-foreground mb-2" />
                              <p className="text-sm font-medium">Click para seleccionar archivo</p>
                              <p className="text-xs text-muted-foreground mt-1">PNG, JPG, SVG hasta 5MB</p>
                            </label>
                          )}
                          <Input
                            id="logo-upload"
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={handleLogoFileChange}
                          />
                        </div>

                        <div className="relative">
                          <div className="absolute inset-0 flex items-center">
                            <span className="w-full border-t" />
                          </div>
                          <div className="relative flex justify-center text-xs uppercase">
                            <span className="bg-background px-2 text-muted-foreground">O ingresa una URL</span>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <Input
                            id="logo_url"
                            type="url"
                            placeholder="https://ejemplo.com/logo.png"
                            value={formData.logo_url}
                            onChange={(e) => setFormData({ ...formData, logo_url: e.target.value })}
                          />
                          {formData.logo_url && (
                            <div className="relative">
                              <img
                                src={formData.logo_url}
                                alt="Logo preview"
                                className="max-h-32 mx-auto object-contain rounded"
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                }}
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2 col-span-2">
                      <Label htmlFor="nombre">Nombre de la Empresa *</Label>
                      <Input
                        id="nombre"
                        placeholder="Ej: Restaurante El Buen Sabor"
                        value={formData.nombre}
                        onChange={(e) => setFormData({ ...formData, nombre: e.target.value })}
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="nombre_fiscal">Nombre Fiscal</Label>
                      <Input
                        id="nombre_fiscal"
                        placeholder="Razón social"
                        value={formData.nombre_fiscal}
                        onChange={(e) => setFormData({ ...formData, nombre_fiscal: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="cif">CIF/NIF</Label>
                      <Input
                        id="cif"
                        placeholder="B12345678"
                        value={formData.cif}
                        onChange={(e) => setFormData({ ...formData, cif: e.target.value })}
                      />
                    </div>

                    {/* Estado y Fecha de Alta */}
                    <div className="space-y-2 col-span-2">
                      <div className="grid grid-cols-3 gap-4">
                        <div className="flex items-center space-x-2">
                          <Checkbox
                            id="activo"
                            checked={formData.activo}
                            onCheckedChange={(checked) => setFormData({ ...formData, activo: checked as boolean })}
                          />
                          <Label htmlFor="activo" className="cursor-pointer">Cliente Activo</Label>
                        </div>
                        <div className="space-y-2 col-span-2">
                          <Label htmlFor="fecha_alta_cliente">Fecha de Alta del Cliente</Label>
                          <Input
                            id="fecha_alta_cliente"
                            type="date"
                            value={formData.fecha_alta_cliente}
                            onChange={(e) => setFormData({ ...formData, fecha_alta_cliente: e.target.value })}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </TabsContent>

              {/* Tab: Contactos */}
              <TabsContent value="contactos" className="space-y-6 mt-6">
                <div className="space-y-4">
                  <h3 className="text-lg font-semibold">Personas de Contacto</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2 col-span-2">
                      <Label htmlFor="persona_contacto">Nombre de la Persona de Contacto</Label>
                      <Input
                        id="persona_contacto"
                        placeholder="Juan Pérez"
                        value={formData.persona_contacto}
                        onChange={(e) => setFormData({ ...formData, persona_contacto: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="telefono">Teléfono</Label>
                      <Input
                        id="telefono"
                        type="tel"
                        placeholder="+34 600 000 000"
                        value={formData.telefono}
                        onChange={(e) => setFormData({ ...formData, telefono: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="email">Correo Electrónico</Label>
                      <Input
                        id="email"
                        type="email"
                        placeholder="contacto@ejemplo.com"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <h3 className="text-lg font-semibold">Encargado</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="nombre_encargado">Nombre del Encargado</Label>
                      <Input
                        id="nombre_encargado"
                        placeholder="María García"
                        value={formData.nombre_encargado}
                        onChange={(e) => setFormData({ ...formData, nombre_encargado: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="telefono_encargado">Teléfono del Encargado</Label>
                      <Input
                        id="telefono_encargado"
                        type="tel"
                        placeholder="+34 600 000 000"
                        value={formData.telefono_encargado}
                        onChange={(e) => setFormData({ ...formData, telefono_encargado: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              </TabsContent>

              {/* Tab: Ubicación */}
              <TabsContent value="ubicacion" className="space-y-6 mt-6">
                <div className="space-y-4">
                  <h3 className="text-lg font-semibold">Dirección</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2 col-span-2">
                      <Label htmlFor="direccion">Dirección</Label>
                      <Input
                        id="direccion"
                        placeholder="Calle Principal, 123"
                        value={formData.direccion}
                        onChange={(e) => setFormData({ ...formData, direccion: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="codigo_postal">Código Postal</Label>
                      <Input
                        id="codigo_postal"
                        placeholder="28001"
                        value={formData.codigo_postal}
                        onChange={(e) => setFormData({ ...formData, codigo_postal: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="poblacion">Población</Label>
                      <Input
                        id="poblacion"
                        placeholder="Madrid"
                        value={formData.poblacion}
                        onChange={(e) => setFormData({ ...formData, poblacion: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2 col-span-2">
                      <Label htmlFor="provincia">Provincia</Label>
                      <Input
                        id="provincia"
                        placeholder="Madrid"
                        value={formData.provincia}
                        onChange={(e) => setFormData({ ...formData, provincia: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              </TabsContent>

              {/* Tab: Fiscal */}
              <TabsContent value="fiscal" className="space-y-6 mt-6">
                <div className="space-y-4">
                  <h3 className="text-lg font-semibold">Información Fiscal</h3>
                  <div className="grid grid-cols-3 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="selector_fiscal">Selector Fiscal</Label>
                      <Select value={formData.selector_fiscal} onValueChange={(value) => setFormData({ ...formData, selector_fiscal: value })}>
                        <SelectTrigger id="selector_fiscal">
                          <SelectValue placeholder="Seleccionar..." />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="nada">Nada</SelectItem>
                          <SelectItem value="ticketbai">TicketBAI</SelectItem>
                          <SelectItem value="verifactu">VeriFactu</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="r_iva">R. IVA</Label>
                      <Input
                        id="r_iva"
                        placeholder="21%"
                        value={formData.r_iva}
                        onChange={(e) => setFormData({ ...formData, r_iva: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="epigrafe">Epígrafe</Label>
                      <Input
                        id="epigrafe"
                        placeholder="Código epígrafe"
                        value={formData.epigrafe}
                        onChange={(e) => setFormData({ ...formData, epigrafe: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              </TabsContent>

              {/* Tab: Asesoría */}
              <TabsContent value="asesoria" className="space-y-6 mt-6">
                <div className="space-y-4">
                  <h3 className="text-lg font-semibold">Información de la Asesoría</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2 col-span-2">
                      <Label htmlFor="nombre_asesoria">Nombre de la Asesoría</Label>
                      <Input
                        id="nombre_asesoria"
                        placeholder="Asesoría Fiscal SL"
                        value={formData.nombre_asesoria}
                        onChange={(e) => setFormData({ ...formData, nombre_asesoria: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="telefono_asesoria">Teléfono Asesoría</Label>
                      <Input
                        id="telefono_asesoria"
                        type="tel"
                        placeholder="+34 600 000 000"
                        value={formData.telefono_asesoria}
                        onChange={(e) => setFormData({ ...formData, telefono_asesoria: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="persona_contacto_asesoria">Persona de Contacto</Label>
                      <Input
                        id="persona_contacto_asesoria"
                        placeholder="Nombre del contacto"
                        value={formData.persona_contacto_asesoria}
                        onChange={(e) => setFormData({ ...formData, persona_contacto_asesoria: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              </TabsContent>

              {/* Tab: Equipos */}
              <TabsContent value="equipos" className="space-y-6 mt-6">
                <div className="space-y-4">
                  <h3 className="text-lg font-semibold">Equipos del Cliente</h3>
                  <p className="text-sm text-muted-foreground">
                    Los equipos se gestionarán después de crear el cliente desde la página de detalle.
                  </p>
                  <div className="p-6 border-2 border-dashed rounded-lg text-center">
                    <p className="text-muted-foreground">Esta sección estará disponible después de crear el cliente</p>
                  </div>
                </div>
              </TabsContent>

              {/* Tab: Archivos PDF */}
              <TabsContent value="archivos" className="space-y-6 mt-6">
                <div className="space-y-4">
                  <h3 className="text-lg font-semibold">Archivos PDF</h3>
                  <p className="text-sm text-muted-foreground">
                    Podrás subir archivos PDF después de crear el cliente desde la página de detalle.
                  </p>
                  <div className="p-6 border-2 border-dashed rounded-lg text-center">
                    <p className="text-muted-foreground">Esta sección estará disponible después de crear el cliente</p>
                  </div>
                </div>
              </TabsContent>

              {/* Tab: Notas */}
              <TabsContent value="notas" className="space-y-6 mt-6">
                <div className="space-y-4">
                  <h3 className="text-lg font-semibold">Notas e Información</h3>
                  <div className="grid grid-cols-1 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="informacion_destacada">Información Destacada</Label>
                      <Textarea
                        id="informacion_destacada"
                        placeholder="Información importante que debe destacarse..."
                        value={formData.informacion_destacada}
                        onChange={(e) => setFormData({ ...formData, informacion_destacada: e.target.value })}
                        rows={2}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="notas_especiales">Notas Especiales</Label>
                      <Textarea
                        id="notas_especiales"
                        placeholder="Notas especiales del cliente..."
                        value={formData.notas_especiales}
                        onChange={(e) => setFormData({ ...formData, notas_especiales: e.target.value })}
                        rows={2}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="notas_adicionales">Notas Adicionales</Label>
                      <Textarea
                        id="notas_adicionales"
                        placeholder="Otras notas adicionales..."
                        value={formData.notas_adicionales}
                        onChange={(e) => setFormData({ ...formData, notas_adicionales: e.target.value })}
                        rows={2}
                      />
                    </div>
                  </div>
                </div>
              </TabsContent>

              {/* Tab: Contrato */}
              <TabsContent value="contrato" className="space-y-6 mt-6">
                <div className="space-y-4">
                  <h3 className="text-lg font-semibold">Contrato de Mantenimiento</h3>
                  <div className="space-y-4">
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="tiene_contrato_mantenimiento"
                        checked={formData.tiene_contrato_mantenimiento}
                        onCheckedChange={(checked) => setFormData({ ...formData, tiene_contrato_mantenimiento: checked as boolean })}
                      />
                      <Label htmlFor="tiene_contrato_mantenimiento" className="cursor-pointer">
                        Tiene Contrato de Mantenimiento
                      </Label>
                    </div>

                    {formData.tiene_contrato_mantenimiento && (
                      <div className="grid grid-cols-3 gap-4 pl-6 border-l-2 border-primary">
                        <div className="space-y-2">
                          <Label htmlFor="tipo_contrato">Tipo de Contrato</Label>
                          <Select value={formData.tipo_contrato} onValueChange={(value) => setFormData({ ...formData, tipo_contrato: value })}>
                            <SelectTrigger id="tipo_contrato">
                              <SelectValue placeholder="Seleccionar..." />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="trimestral">Trimestral</SelectItem>
                              <SelectItem value="semestral">Semestral</SelectItem>
                              <SelectItem value="anual">Anual</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="fecha_alta_contrato">Fecha de Alta</Label>
                          <Input
                            id="fecha_alta_contrato"
                            type="date"
                            value={formData.fecha_alta_contrato}
                            onChange={(e) => setFormData({ ...formData, fecha_alta_contrato: e.target.value })}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="fecha_caducidad_contrato">Fecha de Caducidad</Label>
                          <Input
                            id="fecha_caducidad_contrato"
                            type="date"
                            value={formData.fecha_caducidad_contrato}
                            onChange={(e) => setFormData({ ...formData, fecha_caducidad_contrato: e.target.value })}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </TabsContent>
            </Tabs>

            {/* Botones de acción fijos en la parte inferior */}
            <div className="flex justify-end gap-2 pt-6 border-t sticky bottom-0 bg-background">
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate("/clientes")}
                disabled={uploadingLogo}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={uploadingLogo}>
                {uploadingLogo ? (
                  <>
                    <Upload className="mr-2 h-4 w-4 animate-pulse" />
                    Creando cliente...
                  </>
                ) : (
                  'Crear Cliente'
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};

export default NuevoCliente;
