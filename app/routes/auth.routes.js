import { Router } from "express";
import {
    registrarUsuario,
    loginUsuario,
    obtenerGoogleConfig,
    loginConGoogle,
    solicitarRecuperacion,
    restablecerContrasena
} from "../controllers/auth.controllers.js";

const route = Router();

route.post("/register", registrarUsuario);
route.post("/login", loginUsuario);
route.get("/auth/google-config", obtenerGoogleConfig);
route.post("/auth/google", loginConGoogle);
route.post("/forgot-password", solicitarRecuperacion);
route.post("/reset-password", restablecerContrasena);

export default route;
