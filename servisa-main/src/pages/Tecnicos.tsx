import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Plus, Search, UserCheck, UserX, Edit, X, Upload, Calendar, MapPin, Phone, Mail, Shield } from "lucide-react";
import { toast } from "sonner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { RoleManager } from "@/components/tecnicos/RoleManager";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import type { Database } from "@/integrations/supabase/types";

type UserRole = Database["public"]["Enums"]["app_role"];

interface Tecnico {
  id: string;
  nombre: string;
  apellidos: string | null;
  email: string;
  telefono: string | null;
  foto_url: string | null;
  direccion: string | null;
  especialidades: string[] | null;
  activo: boolean;
  notas: string | null;
  created_at: string;
  roles?: UserRole[];
}

const Tecnicos = () => {
  const navigate = useNavigate();
  const [tecnicos, setTecnicos] = useState<Tecnico[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [editingTecnico, setEditingTecnico] = useState<Tecnico | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [formData, setFormData] = useState({
    nombre: "",
    apellidos: "",
    email: "",
    password: "",
    telefono: "",
    direccion: "",
    fecha_alta: "",
    especialidades: [] as string[],
    nuevaEspecialidad: "",
    activo: true,
    notas: "",
    foto_url: "",
    roles: [] as UserRole[],
  });

  useEffect(() => {
    checkAdminAccess();
    loadTecnicos();
  }, []);

  const checkAdminAccess = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        navigate("/");
        return;
      }

      const { data: rolesData } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id);

      const userRoles = rolesData?.map(r => r.role) || [];
      const hasAdminRole = userRoles.includes("admin");

      if (!hasAdminRole) {
        toast.error("No tienes permisos para acceder a esta sección");
        navigate("/");
        return;
      }

      setIsAdmin(true);
    } catch (error) {
      console.error("Error verificando permisos:", error);
      toast.error("Error al verificar permisos");
      navigate("/");
    }
  };

  const loadTecnicos = async () => {
    try {
      const { data: profilesData, error: profilesError } = await supabase
        .from("profiles")
        .select("*")
        .order("nombre");

      if (profilesError) throw profilesError;

      // Cargar roles para cada técnico
      const tecnicosConRoles = await Promise.all(
        (profilesData || []).map(async (profile) => {
          const { data: rolesData } = await supabase
            .from("user_roles")
            .select("role")
            .eq("user_id", profile.id);

          return {
            ...profile,
            roles: rolesData?.map((r) => r.role) || [],
          };
        })
      );

      setTecnicos(tecnicosConRoles as Tecnico[]);
    } catch (error) {
      console.error("Error cargando técnicos:", error);
      toast.error("Error al cargar técnicos");
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (file: File) => {
    try {
      if (!file.type.startsWith('image/')) {
        toast.error('Por favor selecciona un archivo de imagen');
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        toast.error('El archivo no puede superar los 5MB');
        return;
      }

      setUploadingPhoto(true);
      const fileExt = file.name.split('.').pop();
      const fileName = `${Math.random().toString(36).substring(2)}-${Date.now()}.${fileExt}`;
      const filePath = `tecnicos/${fileName}`;

      // Intentar usar bucket de avatares, si no existe usar client-logos
      let bucketName = 'avatars';
      let { error: uploadError } = await supabase.storage
        .from(bucketName)
        .upload(filePath, file);

      // Si el bucket no existe, usar client-logos
      if (uploadError && uploadError.message.includes('not found')) {
        bucketName = 'client-logos';
        uploadError = (await supabase.storage
          .from(bucketName)
          .upload(filePath, file)).error;
      }

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from(bucketName)
        .getPublicUrl(filePath);

      setFormData({ ...formData, foto_url: publicUrl });
      toast.success("Foto subida correctamente");
    } catch (error: any) {
      console.error("Error subiendo foto:", error);
      toast.error(error.message || "Error al subir foto");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const agregarEspecialidad = () => {
    if (formData.nuevaEspecialidad.trim() && !formData.especialidades.includes(formData.nuevaEspecialidad.trim())) {
      setFormData({
        ...formData,
        especialidades: [...formData.especialidades, formData.nuevaEspecialidad.trim()],
        nuevaEspecialidad: "",
      });
    }
  };

  const eliminarEspecialidad = (index: number) => {
    setFormData({
      ...formData,
      especialidades: formData.especialidades.filter((_, i) => i !== index),
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.nombre || !formData.apellidos || !formData.email || !formData.password || !formData.telefono) {
      toast.error("Por favor completa todos los campos obligatorios");
      return;
    }

    try {
      // Crear usuario en Auth
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: formData.email,
        password: formData.password,
        options: {
          data: {
            nombre: formData.nombre,
            apellidos: formData.apellidos,
          }
        }
      });

      if (authError) throw authError;

      if (!authData.user) {
        throw new Error("No se pudo crear el usuario");
      }

      // Actualizar perfil con información adicional
      const updateData: any = {
        apellidos: formData.apellidos,
        telefono: formData.telefono,
        especialidades: formData.especialidades.length > 0 ? formData.especialidades : null,
        activo: formData.activo,
      };

      if (formData.direccion) updateData.direccion = formData.direccion;
      if (formData.foto_url) updateData.foto_url = formData.foto_url;
      if (formData.notas) updateData.notas = formData.notas;

      const { error: profileError } = await supabase
        .from("profiles")
        .update(updateData)
        .eq("id", authData.user.id);

      if (profileError) throw profileError;

      // Asignar roles
      if (formData.roles.length > 0) {
        const { error: roleError } = await supabase
          .from("user_roles")
          .insert(
            formData.roles.map(role => ({
              user_id: authData.user!.id,
              role: role,
            }))
          );

        if (roleError) throw roleError;
      }

      toast.success("Técnico creado exitosamente");
      setIsDialogOpen(false);
      resetForm();
      loadTecnicos();
    } catch (error: any) {
      console.error("Error creando técnico:", error);
      toast.error(error.message || "Error al crear técnico");
    }
  };

  const handleEdit = (tecnico: Tecnico) => {
    setEditingTecnico(tecnico);
    setFormData({
      nombre: tecnico.nombre,
      apellidos: tecnico.apellidos || "",
      email: tecnico.email,
      password: "",
      telefono: tecnico.telefono || "",
      direccion: tecnico.direccion || "",
      fecha_alta: tecnico.created_at ? tecnico.created_at.split('T')[0] : "",
      especialidades: tecnico.especialidades || [],
      nuevaEspecialidad: "",
      activo: tecnico.activo,
      notas: tecnico.notas || "",
      foto_url: tecnico.foto_url || "",
      roles: tecnico.roles || [],
    });
    setIsEditDialogOpen(true);
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!editingTecnico) return;

    if (!formData.nombre || !formData.apellidos || !formData.email || !formData.telefono) {
      toast.error("Por favor completa todos los campos obligatorios");
      return;
    }

    try {
      const updateData: any = {
        nombre: formData.nombre,
        apellidos: formData.apellidos,
        telefono: formData.telefono,
        especialidades: formData.especialidades.length > 0 ? formData.especialidades : null,
        activo: formData.activo,
      };

      if (formData.direccion) updateData.direccion = formData.direccion;
      if (formData.foto_url) updateData.foto_url = formData.foto_url;
      if (formData.notas) updateData.notas = formData.notas;

      const { error: profileError } = await supabase
        .from("profiles")
        .update(updateData)
        .eq("id", editingTecnico.id);

      if (profileError) throw profileError;

      // Actualizar email en auth si cambió (requiere función admin)
      // Nota: Esto requiere permisos de administrador en Supabase
      // Por ahora, solo actualizamos el perfil
      if (formData.email !== editingTecnico.email) {
        updateData.email = formData.email;
      }

      // Actualizar roles
      const { data: currentRoles } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", editingTecnico.id);

      const currentRolesList = currentRoles?.map(r => r.role) || [];
      const rolesToAdd = formData.roles.filter(r => !currentRolesList.includes(r));
      const rolesToRemove = currentRolesList.filter(r => !formData.roles.includes(r));

      if (rolesToRemove.length > 0) {
        await supabase
          .from("user_roles")
          .delete()
          .eq("user_id", editingTecnico.id)
          .in("role", rolesToRemove);
      }

      if (rolesToAdd.length > 0) {
        await supabase
          .from("user_roles")
          .insert(rolesToAdd.map(role => ({ user_id: editingTecnico.id, role })));
      }

      toast.success("Técnico actualizado exitosamente");
      setIsEditDialogOpen(false);
      setEditingTecnico(null);
      resetForm();
      loadTecnicos();
    } catch (error: any) {
      console.error("Error actualizando técnico:", error);
      toast.error(error.message || "Error al actualizar técnico");
    }
  };

  const resetForm = () => {
    setFormData({
      nombre: "",
      apellidos: "",
      email: "",
      password: "",
      telefono: "",
      direccion: "",
      fecha_alta: "",
      especialidades: [],
      nuevaEspecialidad: "",
      activo: true,
      notas: "",
      foto_url: "",
      roles: [],
    });
  };

  const toggleActivo = async (id: string, activo: boolean) => {
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ activo: !activo })
        .eq("id", id);

      if (error) throw error;
      toast.success(`Técnico ${!activo ? "activado" : "desactivado"}`);
      loadTecnicos();
    } catch (error) {
      console.error("Error actualizando técnico:", error);
      toast.error("Error al actualizar técnico");
    }
  };

  const filteredTecnicos = tecnicos.filter(t =>
    t.nombre.toLowerCase().includes(searchTerm.toLowerCase()) ||
    t.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (t.apellidos && t.apellidos.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  if (!isAdmin) {
    return null;
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto mb-4"></div>
          <p className="text-muted-foreground">Cargando técnicos...</p>
        </div>
      </div>
    );
  }

  const renderForm = (isEdit: boolean = false) => (
    <form onSubmit={isEdit ? handleUpdate : handleSubmit} className="space-y-4">
      {/* Foto del técnico */}
      <div className="flex flex-col items-center gap-4">
        <Label>Foto del Técnico</Label>
        <div className="relative">
          <Avatar className="h-24 w-24">
            <AvatarImage src={formData.foto_url} alt={formData.nombre} />
            <AvatarFallback className="text-2xl">
              {formData.nombre.charAt(0) || "T"}
            </AvatarFallback>
          </Avatar>
          <label className="absolute bottom-0 right-0 bg-primary text-primary-foreground rounded-full p-2 cursor-pointer hover:bg-primary/90">
            <Upload className="h-4 w-4" />
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFileUpload(file);
              }}
              disabled={uploadingPhoto}
            />
          </label>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label htmlFor="nombre">Nombre *</Label>
          <Input
            id="nombre"
            value={formData.nombre}
            onChange={(e) => setFormData({ ...formData, nombre: e.target.value })}
            required
          />
        </div>
        <div>
          <Label htmlFor="apellidos">Apellidos *</Label>
          <Input
            id="apellidos"
            value={formData.apellidos}
            onChange={(e) => setFormData({ ...formData, apellidos: e.target.value })}
            required
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label htmlFor="email">Correo electrónico *</Label>
          <Input
            id="email"
            type="email"
            value={formData.email}
            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            required
          />
        </div>
        <div>
          <Label htmlFor="telefono">Teléfono *</Label>
          <Input
            id="telefono"
            type="tel"
            value={formData.telefono}
            onChange={(e) => setFormData({ ...formData, telefono: e.target.value })}
            required
          />
        </div>
      </div>

      <div>
        <Label htmlFor="direccion">Dirección</Label>
        <Input
          id="direccion"
          value={formData.direccion}
          onChange={(e) => setFormData({ ...formData, direccion: e.target.value })}
        />
      </div>

      {isEdit && (
        <div>
          <Label htmlFor="fecha_alta">Fecha de Alta en Servisa</Label>
          <Input
            id="fecha_alta"
            type="date"
            value={formData.fecha_alta}
            onChange={(e) => setFormData({ ...formData, fecha_alta: e.target.value })}
            disabled
          />
          <p className="text-xs text-muted-foreground mt-1">Esta fecha no se puede modificar</p>
        </div>
      )}

      <div>
        <Label htmlFor="password">Contraseña {isEdit ? "(dejar vacío para no cambiar)" : "*"}</Label>
        <Input
          id="password"
          type="password"
          value={formData.password}
          onChange={(e) => setFormData({ ...formData, password: e.target.value })}
          required={!isEdit}
          minLength={6}
        />
      </div>

      {/* Especialidades */}
      <div>
        <Label>Especialidades</Label>
        <div className="flex gap-2 mb-2">
          <Input
            value={formData.nuevaEspecialidad}
            onChange={(e) => setFormData({ ...formData, nuevaEspecialidad: e.target.value })}
            placeholder="Nueva especialidad"
            onKeyPress={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                agregarEspecialidad();
              }
            }}
          />
          <Button type="button" onClick={agregarEspecialidad} variant="outline">
            <Plus className="h-4 w-4" />
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          {formData.especialidades.map((esp, index) => (
            <Badge key={index} variant="secondary" className="flex items-center gap-1">
              {esp}
              <button
                type="button"
                onClick={() => eliminarEspecialidad(index)}
                className="ml-1 hover:text-destructive"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      </div>

      {/* Roles */}
      <div>
        <Label>Roles</Label>
        <div className="space-y-2 mt-2">
          {(["admin", "tecnico", "comercial", "proveedor"] as UserRole[]).map((role) => (
            <div key={role} className="flex items-center space-x-2">
              <Checkbox
                id={role}
                checked={formData.roles.includes(role)}
                onCheckedChange={(checked) => {
                  if (checked) {
                    setFormData({
                      ...formData,
                      roles: [...formData.roles, role],
                    });
                  } else {
                    setFormData({
                      ...formData,
                      roles: formData.roles.filter((r) => r !== role),
                    });
                  }
                }}
              />
              <Label htmlFor={role} className="cursor-pointer capitalize">
                {role === "admin" ? "Administrador" : role === "tecnico" ? "Técnico" : role === "comercial" ? "Comercial" : "Proveedor"}
              </Label>
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center space-x-2">
        <Checkbox
          id="activo"
          checked={formData.activo}
          onCheckedChange={(checked) => setFormData({ ...formData, activo: checked as boolean })}
        />
        <Label htmlFor="activo" className="cursor-pointer">
          Técnico activo
        </Label>
        <span className="text-xs text-muted-foreground">
          (Si está marcado, el técnico aparecerá en la base de datos; si no, permanecerá en segundo plano)
        </span>
      </div>

      <div>
        <Label htmlFor="notas">Notas adicionales</Label>
        <Textarea
          id="notas"
          value={formData.notas}
          onChange={(e) => setFormData({ ...formData, notas: e.target.value })}
          rows={4}
          placeholder="Notas adicionales sobre el técnico..."
        />
      </div>

      <DialogFooter>
        <Button type="submit">{isEdit ? "Actualizar" : "Crear"}</Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            if (isEdit) {
              setIsEditDialogOpen(false);
              setEditingTecnico(null);
            } else {
              setIsDialogOpen(false);
            }
            resetForm();
          }}
        >
          Cancelar
        </Button>
      </DialogFooter>
    </form>
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Técnicos</h1>
          <p className="text-muted-foreground">Gestión de personal técnico (Solo administradores)</p>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={resetForm}>
              <Plus className="h-4 w-4 mr-2" />
              Nuevo Técnico
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Crear Nuevo Técnico</DialogTitle>
              <DialogDescription>
                Completa todos los campos obligatorios (*) para crear un nuevo técnico
              </DialogDescription>
            </DialogHeader>
            {renderForm(false)}
          </DialogContent>
        </Dialog>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
        <Input
          placeholder="Buscar técnicos..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="pl-10"
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {filteredTecnicos.map((tecnico) => (
          <Card key={tecnico.id} className="hover:shadow-lg transition-shadow">
            <CardHeader>
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <Avatar className="h-12 w-12">
                    <AvatarImage src={tecnico.foto_url || undefined} alt={tecnico.nombre} />
                    <AvatarFallback>
                      {tecnico.nombre.charAt(0)}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <CardTitle className="text-lg">{tecnico.nombre} {tecnico.apellidos}</CardTitle>
                    <p className="text-sm text-muted-foreground flex items-center gap-1">
                      <Mail className="h-3 w-3" />
                      {tecnico.email}
                    </p>
                  </div>
                </div>
                <div className="flex gap-1">
                  <Button
                    size="icon"
                    variant="outline"
                    onClick={() => handleEdit(tecnico)}
                  >
                    <Edit className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant={tecnico.activo ? "default" : "secondary"}
                    onClick={() => toggleActivo(tecnico.id, tecnico.activo)}
                  >
                    {tecnico.activo ? <UserCheck className="h-4 w-4" /> : <UserX className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {tecnico.telefono && (
                  <p className="text-sm flex items-center gap-2">
                    <Phone className="h-4 w-4 text-muted-foreground" />
                    <span className="font-medium">Tel:</span> {tecnico.telefono}
                  </p>
                )}

                {tecnico.direccion && (
                  <p className="text-sm flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-muted-foreground" />
                    <span>{tecnico.direccion}</span>
                  </p>
                )}

                <p className="text-sm flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <span className="font-medium">Alta:</span>{" "}
                  {new Date(tecnico.created_at).toLocaleDateString('es-ES')}
                </p>

                {/* Roles */}
                {tecnico.roles && tecnico.roles.length > 0 && (
                  <div>
                    <p className="text-xs font-medium text-muted-foreground mb-1 flex items-center gap-1">
                      <Shield className="h-3 w-3" />
                      Roles:
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {tecnico.roles.map((role, idx) => {
                        const variant = role === "admin" ? "destructive" : role === "comercial" ? "secondary" : "default";
                        const label = role === "admin" ? "Admin" : role === "tecnico" ? "Técnico" : role === "comercial" ? "Comercial" : "Proveedor";
                        return (
                          <Badge key={idx} variant={variant as any} className="text-xs">
                            {label}
                          </Badge>
                        );
                      })}
                    </div>
                  </div>
                )}

                {tecnico.especialidades && tecnico.especialidades.length > 0 && (
                  <div>
                    <p className="text-xs font-medium text-muted-foreground mb-1">Especialidades:</p>
                    <div className="flex flex-wrap gap-1">
                      {tecnico.especialidades.map((esp, idx) => (
                        <Badge key={idx} variant="outline" className="text-xs">
                          {esp}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                <Badge variant={tecnico.activo ? "default" : "secondary"}>
                  {tecnico.activo ? "Activo" : "Inactivo"}
                </Badge>

                {tecnico.notas && (
                  <div className="pt-2 border-t">
                    <p className="text-xs font-medium text-muted-foreground mb-1">Notas:</p>
                    <p className="text-xs text-muted-foreground line-clamp-2">{tecnico.notas}</p>
                  </div>
                )}

                {/* Role Manager */}
                <RoleManager
                  userId={tecnico.id}
                  userName={`${tecnico.nombre} ${tecnico.apellidos || ''}`}
                  onRolesUpdated={loadTecnicos}
                />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Diálogo de Edición */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Editar Técnico</DialogTitle>
            <DialogDescription>
              Modifica la información del técnico
            </DialogDescription>
          </DialogHeader>
          {renderForm(true)}
        </DialogContent>
      </Dialog>

      {filteredTecnicos.length === 0 && (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-muted-foreground">No se encontraron técnicos</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default Tecnicos;
