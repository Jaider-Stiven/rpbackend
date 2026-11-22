import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { pool } from "../config/db/basedatos.js";
import config from "../config/enviroments/index.js";

// ==========================================
// CONTROLADOR: REGISTRO DE USUARIOS (MYSQL + BCRYPT)
// ==========================================
/**
 * Registra un nuevo usuario cliente en la base de datos MySQL.
 * POST /api/register
 */
export const registrarUsuario = async (req, res) => {
    try {
        const usuario = req.body.usuario || req.body.username;
        const contrasena = req.body.contraseña || req.body.contrasena || req.body.password;

        // 1. Validar campos obligatorios
        if (!usuario || !contrasena) {
            return res.status(400).json({
                error: "Error: El usuario y la contraseña son obligatorios para el registro."
            });
        }

        // 2. Verificar si el usuario ya está registrado
        const [usuariosExistentes] = await pool.query(
            "SELECT id FROM usuarios WHERE usuario = ?",
            [usuario.trim()]
        );

        if (usuariosExistentes.length > 0) {
            return res.status(400).json({
                error: "Error: El nombre de usuario ya está registrado en FoodExpress."
            });
        }

        // 3. Hashear la contraseña con bcrypt (10 rondas de sal)
        const hash = await bcrypt.hash(contrasena, 10);

        // 4. Insertar usuario con rol "cliente" por defecto y contraseña hasheada
        const [result] = await pool.query(
            "INSERT INTO usuarios (usuario, contraseña, rol) VALUES (?, ?, 'cliente')",
            [usuario.trim(), hash]
        );

        return res.status(201).json({
            mensaje: "Usuario registrado de manera satisfactoria en FoodExpress",
            usuario: usuario.trim()
        });

    } catch (error) {
        return res.status(500).json({
            error: "Error interno del servidor al registrar el usuario: " + error.message
        });
    }
};


// ==========================================
// CONTROLADOR: INICIO DE SESIÓN (LOGIN + BCRYPT + ROL EN JWT)
// ==========================================
/**
 * Autentica a un usuario y devuelve un JWT con su rol incluido.
 * POST /api/login
 */
export const loginUsuario = async (req, res) => {
    try {
        const usuario = req.body.usuario || req.body.username;
        const contrasena = req.body.contraseña || req.body.contrasena || req.body.password;

        // 1. Validar campos obligatorios
        if (!usuario || !contrasena) {
            return res.status(400).json({
                error: "Debe ingresar usuario y contraseña para iniciar sesión."
            });
        }

        // 2. Buscar usuario por nombre (sin comparar contraseña en SQL)
        const [rows] = await pool.query(
            "SELECT * FROM usuarios WHERE usuario = ?",
            [usuario.trim()]
        );

        if (rows.length === 0) {
            return res.status(401).json({ error: "error en la autenticación" });
        }

        const usuarioData = rows[0];

        // 3. Verificar contraseña con bcrypt (con fallback a texto plano para compatibilidad)
        let esValida = false;
        try {
            if (usuarioData.contraseña && usuarioData.contraseña.startsWith("$2")) {
                esValida = await bcrypt.compare(contrasena, usuarioData.contraseña);
            } else {
                esValida = (contrasena === usuarioData.contraseña);
            }
        } catch (e) {
            esValida = (contrasena === usuarioData.contraseña);
        }

        if (!esValida) {
            return res.status(401).json({ error: "error en la autenticación" });
        }

        // 4. Generar JWT incluyendo el rol del usuario
        const token = jwt.sign(
            {
                id: usuarioData.id,
                usuario: usuarioData.usuario,
                rol: usuarioData.rol
            },
            config.jwt.secret,
            { expiresIn: config.jwt.expiresIn }
        );

        // 5. Respuesta exitosa con rol para que el frontend enrute correctamente
        return res.status(200).json({
            mensaje: "autenticación satisfactoria",
            usuario: usuarioData.usuario,
            rol: usuarioData.rol,
            token: token
        });

    } catch (error) {
        return res.status(500).json({
            error: "Error interno del servidor al iniciar sesión: " + error.message
        });
    }
};
