import { Router } from "express";
import authRoutes from "./auth.routes.js";
import usuariosRoutes from "./usuarios.routes.js";
import pedidosRoutes from "./pedidos.routes.js";

const route = Router();

// Autenticación: registro y login
route.use("/api", authRoutes);
// CRUD de usuarios (protegido por token)
route.use("/api/usuarios", usuariosRoutes);
// Pedidos: cliente crea, cocina gestiona
route.use("/api/pedidos", pedidosRoutes);

export default route;
