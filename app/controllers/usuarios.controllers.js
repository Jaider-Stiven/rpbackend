import bcrypt from "bcryptjs";
import { pool } from "../config/db/basedatos.js";

const ROLES_VALIDOS = ["cliente", "cocina", "admin"];

// ==========================================
// 1. GET: OBTENER TODOS LOS USUARIOS
// ==========================================
export const obtenerUsuarios = async (req, res) => {
    try {
        const [rows] = await pool.query("SELECT id, usuario, correo, rol FROM usuarios ORDER BY id DESC");
        return res.status(200).json(rows);
    } catch (error) {
        return res.status(500).json({
            error: "Error al obtener la lista de usuarios: " + error.message
        });
    }
};

// ==========================================
// 2. GET: OBTENER UN USUARIO POR ID
// ==========================================
export const obtenerUsuarioPorId = async (req, res) => {
    try {
        const { id } = req.params;
        const [rows] = await pool.query("SELECT id, usuario, correo, rol FROM usuarios WHERE id = ?", [id]);
        
        if (rows.length === 0) {
            return res.status(404).json({
                error: "Usuario no encontrado"
            });
        }
        
        return res.status(200).json(rows[0]);
    } catch (error) {
        return res.status(500).json({
            error: "Error al obtener el usuario: " + error.message
        });
    }
};

// ==========================================
// 3. POST: CREAR UN NUEVO USUARIO (CON ROL Y BCRYPT)
// ==========================================
export const crearUsuario = async (req, res) => {
    try {
        const usuario = req.body.usuario || req.body.username;
        const contrasena = req.body.contraseña || req.body.contrasena || req.body.password;
        const rol = (req.body.rol || "cliente").trim().toLowerCase();

        if (!usuario || !contrasena) {
            return res.status(400).json({
                error: "El usuario y la contraseña son obligatorios."
            });
        }

        if (!ROLES_VALIDOS.includes(rol)) {
            return res.status(400).json({
                error: `Rol inválido. Debe ser uno de: ${ROLES_VALIDOS.join(", ")}.`
            });
        }

        // Verificar duplicados
        const [existente] = await pool.query("SELECT id FROM usuarios WHERE usuario = ?", [usuario.trim()]);
        if (existente.length > 0) {
            return res.status(400).json({
                error: "El nombre de usuario ya está registrado."
            });
        }

        const hash = await bcrypt.hash(contrasena, 10);

        // Insertar usuario
        const [result] = await pool.query(
            "INSERT INTO usuarios (usuario, contraseña, rol) VALUES (?, ?, ?)",
            [usuario.trim(), hash, rol]
        );

        return res.status(201).json({
            mensaje: "Usuario creado exitosamente",
            id: result.insertId,
            usuario: usuario.trim(),
            rol
        });
    } catch (error) {
        return res.status(500).json({
            error: "Error al crear el usuario: " + error.message
        });
    }
};

// ==========================================
// 4. PATCH: ACTUALIZAR UN USUARIO EXISTENTE
// ==========================================
export const actualizarUsuario = async (req, res) => {
    try {
        const { id } = req.params;
        const usuario = req.body.usuario || req.body.username;
        const contrasena = req.body.contraseña || req.body.contrasena || req.body.password;
        const rol = req.body.rol ? req.body.rol.trim().toLowerCase() : undefined;

        if (!usuario && !contrasena && !rol) {
            return res.status(400).json({
                error: "Debe proporcionar al menos un campo a actualizar (usuario, contraseña o rol)."
            });
        }

        if (rol && !ROLES_VALIDOS.includes(rol)) {
            return res.status(400).json({
                error: `Rol inválido. Debe ser uno de: ${ROLES_VALIDOS.join(", ")}.`
            });
        }

        // Verificar si el usuario existe
        const [rows] = await pool.query("SELECT id FROM usuarios WHERE id = ?", [id]);
        if (rows.length === 0) {
            return res.status(404).json({
                error: "Usuario no encontrado"
            });
        }

        const fieldsToUpdate = [];
        const values = [];

        if (usuario) {
            const [duplicado] = await pool.query("SELECT id FROM usuarios WHERE usuario = ? AND id != ?", [usuario.trim(), id]);
            if (duplicado.length > 0) {
                return res.status(400).json({
                    error: "El nombre de usuario ya está en uso."
                });
            }
            fieldsToUpdate.push("usuario = ?");
            values.push(usuario.trim());
        }

        if (contrasena) {
            const hash = await bcrypt.hash(contrasena, 10);
            fieldsToUpdate.push("contraseña = ?");
            values.push(hash);
        }

        if (rol) {
            fieldsToUpdate.push("rol = ?");
            values.push(rol);
        }

        values.push(id);

        const sql = `UPDATE usuarios SET ${fieldsToUpdate.join(", ")} WHERE id = ?`;
        await pool.query(sql, values);

        return res.status(200).json({
            mensaje: "Usuario actualizado exitosamente"
        });
    } catch (error) {
        return res.status(500).json({
            error: "Error al actualizar el usuario: " + error.message
        });
    }
};

// ==========================================
// 5. DELETE: ELIMINAR UN USUARIO
// ==========================================
export const eliminarUsuario = async (req, res) => {
    try {
        const { id } = req.params;

        if (req.usuario && Number(id) === Number(req.usuario.id)) {
            return res.status(400).json({
                error: "No puedes eliminar tu propia cuenta de administrador mientras estás conectado."
            });
        }

        const [rows] = await pool.query("SELECT id FROM usuarios WHERE id = ?", [id]);
        if (rows.length === 0) {
            return res.status(404).json({
                error: "Usuario no encontrado"
            });
        }

        await pool.query("DELETE FROM usuarios WHERE id = ?", [id]);

        return res.status(200).json({
            mensaje: "Usuario eliminado exitosamente"
        });
    } catch (error) {
        return res.status(500).json({
            error: "Error al eliminar el usuario: " + error.message
        });
    }
};

// ==========================================
// 6. PUT: REEMPLAZAR/ACTUALIZAR COMPLETAMENTE UN USUARIO EXISTENTE
// ==========================================
export const reemplazarUsuario = async (req, res) => {
    try {
        const { id } = req.params;
        const usuario = req.body.usuario || req.body.username;
        const contrasena = req.body.contraseña || req.body.contrasena || req.body.password;
        const rol = (req.body.rol || "cliente").trim().toLowerCase();

        if (!usuario || !contrasena) {
            return res.status(400).json({
                error: "El usuario y la contraseña son obligatorios para la actualización completa (PUT)."
            });
        }

        if (!ROLES_VALIDOS.includes(rol)) {
            return res.status(400).json({
                error: `Rol inválido. Debe ser uno de: ${ROLES_VALIDOS.join(", ")}.`
            });
        }

        const [rows] = await pool.query("SELECT id FROM usuarios WHERE id = ?", [id]);
        if (rows.length === 0) {
            return res.status(404).json({
                error: "Usuario no encontrado"
            });
        }

        const [duplicado] = await pool.query("SELECT id FROM usuarios WHERE usuario = ? AND id != ?", [usuario.trim(), id]);
        if (duplicado.length > 0) {
            return res.status(400).json({
                error: "El nombre de usuario ya está en uso."
            });
        }

        const hash = await bcrypt.hash(contrasena, 10);

        await pool.query(
            "UPDATE usuarios SET usuario = ?, contraseña = ?, rol = ? WHERE id = ?",
            [usuario.trim(), hash, rol, id]
        );

        return res.status(200).json({
            mensaje: "Usuario reemplazado completamente con éxito"
        });
    } catch (error) {
        return res.status(500).json({
            error: "Error al reemplazar el usuario: " + error.message
        });
    }
};

