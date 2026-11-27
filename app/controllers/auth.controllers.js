import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import nodemailer from "nodemailer";
import { pool } from "../config/db/basedatos.js";
import config from "../config/enviroments/index.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const buildUserJwt = (u) => {
    return jwt.sign(
        {
            id: u.id,
            usuario: u.usuario,
            correo: u.correo || null,
            rol: u.rol || "cliente"
        },
        config.jwt.secret,
        { expiresIn: config.jwt.expiresIn }
    );
};

// ==========================================
// 1. REGISTRO DE USUARIOS (RF01: usuario + correo + contraseña)
// ==========================================
export const registrarUsuario = async (req, res) => {
    try {
        const usuario = (req.body.usuario || req.body.username || "").trim();
        const correo = (req.body.correo || req.body.email || "").trim().toLowerCase();
        const contrasena = req.body.contraseña || req.body.contrasena || req.body.password;

        if (!usuario || !correo || !contrasena) {
            return res.status(400).json({
                error: "Error: El usuario, correo electrónico y contraseña son obligatorios."
            });
        }

        if (!EMAIL_REGEX.test(correo)) {
            return res.status(400).json({
                error: "Error: Ingresa un correo electrónico válido."
            });
        }

        if (contrasena.length < 4) {
            return res.status(400).json({
                error: "Error: La contraseña debe tener al menos 4 caracteres."
            });
        }

        const [existentes] = await pool.query(
            "SELECT id, usuario, correo FROM usuarios WHERE usuario = ? OR correo = ?",
            [usuario, correo]
        );

        if (existentes.length > 0) {
            const dup = existentes[0];
            if (dup.correo && dup.correo.toLowerCase() === correo) {
                return res.status(400).json({ error: "Error: Ese correo electrónico ya está registrado en FoodExpress." });
            }
            return res.status(400).json({ error: "Error: El nombre de usuario ya está registrado en FoodExpress." });
        }

        const hash = await bcrypt.hash(contrasena, 10);

        await pool.query(
            "INSERT INTO usuarios (usuario, correo, contraseña, rol) VALUES (?, ?, ?, 'cliente')",
            [usuario, correo, hash]
        );

        return res.status(201).json({
            mensaje: "Usuario registrado de manera satisfactoria en FoodExpress",
            usuario,
            correo
        });
    } catch (error) {
        return res.status(500).json({
            error: "Error interno del servidor al registrar el usuario: " + error.message
        });
    }
};

// ==========================================
// 2. INICIO DE SESIÓN (RF03, RF05, RF06: usuario o correo + contraseña)
// ==========================================
export const loginUsuario = async (req, res) => {
    try {
        const identificador = (req.body.usuario || req.body.username || req.body.correo || req.body.email || "").trim();
        const contrasena = req.body.contraseña || req.body.contrasena || req.body.password;

        if (!identificador || !contrasena) {
            return res.status(400).json({
                error: "Debe ingresar usuario/correo y contraseña para iniciar sesión."
            });
        }

        const [rows] = await pool.query(
            "SELECT * FROM usuarios WHERE usuario = ? OR correo = ?",
            [identificador, identificador.toLowerCase()]
        );

        if (rows.length === 0) {
            return res.status(401).json({ error: "error en la autenticación" });
        }

        const usuarioData = rows[0];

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

        const token = buildUserJwt(usuarioData);

        return res.status(200).json({
            mensaje: "autenticación satisfactoria",
            usuario: usuarioData.usuario,
            correo: usuarioData.correo || null,
            rol: usuarioData.rol || "cliente",
            token
        });
    } catch (error) {
        return res.status(500).json({
            error: "Error interno del servidor al iniciar sesión: " + error.message
        });
    }
};

// ==========================================
// 3. CONFIGURACIÓN PÚBLICA GOOGLE CLIENT ID
// ==========================================
export const obtenerGoogleConfig = (req, res) => {
    return res.status(200).json({
        clientId: config.googleClientId || null
    });
};

// ==========================================
// 4. REGISTRO / LOGIN CON GOOGLE (RF02)
// ==========================================
export const loginConGoogle = async (req, res) => {
    try {
        const { credential } = req.body;
        if (!credential) {
            return res.status(400).json({ error: "No se recibió el token de Google." });
        }

        const googleRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
        if (!googleRes.ok) {
            return res.status(401).json({ error: "Token de Google inválido o expirado." });
        }

        const payload = await googleRes.json();
        const emailVerified = payload.email_verified === true || payload.email_verified === "true";

        if (!payload.email || !emailVerified) {
            return res.status(401).json({ error: "La cuenta de Google no tiene un correo verificado." });
        }

        if (config.googleClientId && payload.aud !== config.googleClientId) {
            return res.status(401).json({ error: "El token de Google no corresponde a esta aplicación." });
        }

        const correo = payload.email.toLowerCase();
        const googleId = payload.sub;

        const [rows] = await pool.query(
            "SELECT * FROM usuarios WHERE google_id = ? OR correo = ?",
            [googleId, correo]
        );

        let usuarioData;
        if (rows.length > 0) {
            usuarioData = rows[0];
            if (!usuarioData.google_id) {
                await pool.query("UPDATE usuarios SET google_id = ? WHERE id = ?", [googleId, usuarioData.id]);
            }
        } else {
            // Crear nombre de usuario único basado en el nombre o correo
            const baseName = (payload.name || correo.split("@")[0])
                .replace(/[^a-zA-Z0-9_]/g, "")
                .slice(0, 25) || "cliente";

            let nombreFinal = baseName;
            const [dup] = await pool.query("SELECT id FROM usuarios WHERE usuario = ?", [nombreFinal]);
            if (dup.length > 0) {
                nombreFinal = `${baseName}_${Math.floor(100 + Math.random() * 900)}`;
            }

            const randomPass = crypto.randomBytes(24).toString("hex");
            const hash = await bcrypt.hash(randomPass, 10);

            const [insertRes] = await pool.query(
                "INSERT INTO usuarios (usuario, correo, contraseña, rol, google_id) VALUES (?, ?, ?, 'cliente', ?)",
                [nombreFinal, correo, hash, googleId]
            );

            const [createdRows] = await pool.query("SELECT * FROM usuarios WHERE id = ?", [insertRes.insertId]);
            usuarioData = createdRows[0];
        }

        const token = buildUserJwt(usuarioData);

        return res.status(200).json({
            mensaje: "autenticación con Google satisfactoria",
            usuario: usuarioData.usuario,
            correo: usuarioData.correo,
            rol: usuarioData.rol || "cliente",
            token
        });
    } catch (error) {
        return res.status(500).json({
            error: "Error en autenticación con Google: " + error.message
        });
    }
};

// ==========================================
// 5. SOLICITAR RECUPERACIÓN DE CONTRASEÑA (RF04)
// ==========================================
export const solicitarRecuperacion = async (req, res) => {
    try {
        const correo = (req.body.correo || req.body.email || "").trim().toLowerCase();
        if (!correo || !EMAIL_REGEX.test(correo)) {
            return res.status(400).json({ error: "Ingresa un correo electrónico válido." });
        }

        const [rows] = await pool.query("SELECT id, usuario, correo FROM usuarios WHERE correo = ?", [correo]);
        if (rows.length === 0) {
            return res.status(404).json({ error: "No existe una cuenta registrada con ese correo electrónico." });
        }

        if (!config.smtp.user || !config.smtp.pass) {
            return res.status(503).json({
                error: "El servicio de correo SMTP aún no está configurado en Render (SMTP_USER / SMTP_PASS)."
            });
        }

        const user = rows[0];
        const codigo = String(Math.floor(100000 + Math.random() * 900000));

        await pool.query(
            "UPDATE usuarios SET reset_code = ?, reset_expires = DATE_ADD(NOW(), INTERVAL 15 MINUTE) WHERE id = ?",
            [codigo, user.id]
        );

        const transporter = nodemailer.createTransport({
            host: config.smtp.host,
            port: config.smtp.port,
            secure: config.smtp.port === 465,
            auth: {
                user: config.smtp.user,
                pass: config.smtp.pass
            }
        });

        await transporter.sendMail({
            from: `"FoodExpress Soporte" <${config.smtp.user}>`,
            to: user.correo,
            subject: "Código de recuperación de contraseña - FoodExpress",
            html: `
                <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;background:#f8fafc;border-radius:12px;border:1px solid #e2e8f0;">
                    <h2 style="color:#ff5e36;margin-top:0;">FoodExpress</h2>
                    <p>Hola <strong>${user.usuario}</strong>,</p>
                    <p>Recibimos una solicitud para restablecer tu contraseña. Usa el siguiente código de verificación (válido por 15 minutos):</p>
                    <div style="background:#111827;color:#ffffff;font-size:28px;font-weight:bold;letter-spacing:6px;text-align:center;padding:16px;border-radius:8px;margin:20px 0;">
                        ${codigo}
                    </div>
                    <p style="color:#64748b;font-size:12px;">Si no solicitaste este cambio, puedes ignorar este mensaje.</p>
                </div>
            `
        });

        return res.status(200).json({
            mensaje: "Código de verificación enviado a tu correo electrónico."
        });
    } catch (error) {
        return res.status(500).json({
            error: "Error al enviar correo de recuperación: " + error.message
        });
    }
};

// ==========================================
// 6. RESTABLECER CONTRASEÑA CON CÓDIGO (RF04)
// ==========================================
export const restablecerContrasena = async (req, res) => {
    try {
        const correo = (req.body.correo || req.body.email || "").trim().toLowerCase();
        const codigo = String(req.body.codigo || req.body.code || "").trim();
        const nuevaContrasena = req.body.nuevaContrasena || req.body.password || req.body.contraseña;

        if (!correo || !codigo || !nuevaContrasena) {
            return res.status(400).json({ error: "Correo, código y nueva contraseña son obligatorios." });
        }

        if (nuevaContrasena.length < 4) {
            return res.status(400).json({ error: "La nueva contraseña debe tener al menos 4 caracteres." });
        }

        const [rows] = await pool.query(
            "SELECT id FROM usuarios WHERE correo = ? AND reset_code = ? AND reset_expires > NOW()",
            [correo, codigo]
        );

        if (rows.length === 0) {
            return res.status(400).json({ error: "Código inválido o expirado." });
        }

        const hash = await bcrypt.hash(nuevaContrasena, 10);
        await pool.query(
            "UPDATE usuarios SET contraseña = ?, reset_code = NULL, reset_expires = NULL WHERE id = ?",
            [hash, rows[0].id]
        );

        return res.status(200).json({
            mensaje: "Contraseña restablecida exitosamente. Ya puedes iniciar sesión."
        });
    } catch (error) {
        return res.status(500).json({
            error: "Error al restablecer la contraseña: " + error.message
        });
    }
};
