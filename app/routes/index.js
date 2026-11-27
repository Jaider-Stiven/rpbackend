import { Router } from "express";
import authRoutes from "./auth.routes.js";
import usuariosRoutes from "./usuarios.routes.js";
import pedidosRoutes from "./pedidos.routes.js";
import finanzasRoutes from "./finanzas.routes.js";

const route = Router();

// Autenticación: registro, login, Google y recuperación
route.use("/api", authRoutes);
// CRUD de usuarios (protegido por token y rol admin)
route.use("/api/usuarios", usuariosRoutes);
// Pedidos: cliente crea, cocina gestiona
route.use("/api/pedidos", pedidosRoutes);
// Finanzas: tarifas, transacciones y reportes
route.use("/api/finanzas", finanzasRoutes);

export default route;
