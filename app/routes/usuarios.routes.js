import { Router } from "express";
import {
    obtenerUsuarios,
    obtenerUsuarioPorId,
    crearUsuario,
    actualizarUsuario,
    reemplazarUsuario,
    eliminarUsuario
} from "../controllers/usuarios.controllers.js";
import { verificarToken } from "../middlewares/auth.middleware.js";
import { verificarRol } from "../middlewares/roles.middleware.js";

const route = Router();

// Proteger todas las rutas de /api/usuarios con Token + rol de Administrador
route.use(verificarToken);
route.use(verificarRol("admin"));

// Definir las rutas CRUD para /api/usuarios
route.get("/", obtenerUsuarios);
route.get("/:id", obtenerUsuarioPorId);
route.post("/", crearUsuario);
route.patch("/:id", actualizarUsuario);
route.put("/:id", reemplazarUsuario);
route.delete("/:id", eliminarUsuario);

export default route;
