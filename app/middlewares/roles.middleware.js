// ==========================================
// MIDDLEWARE: VERIFICAR ROL DE USUARIO
// ==========================================
/**
 * Genera un middleware que solo permite el acceso a usuarios con el rol indicado.
 * Debe usarse DESPUÉS de verificarToken.
 * Ejemplo: route.get("/cocina", verificarToken, verificarRol("cocina"), handler)
 */
export const verificarRol = (...rolesPermitidos) => {
    return (req, res, next) => {
        const rol = req.usuario?.rol || 'cliente';
        if (!rol || !rolesPermitidos.includes(rol)) {
            return res.status(403).json({
                error: `Acceso denegado. Se requiere uno de estos roles: ${rolesPermitidos.join(", ")}. Tu rol actual es: ${rol || "desconocido"}.`
            });
        }
        next();
    };
};
