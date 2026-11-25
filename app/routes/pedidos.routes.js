import { Router } from "express";
import {
    crearPedido,
    obtenerPedidos,
    obtenerMisPedidos,
    actualizarEstadoPedido,
    eliminarPedido
} from "../controllers/pedidos.controllers.js";
import { verificarToken } from "../middlewares/auth.middleware.js";
import { verificarRol } from "../middlewares/roles.middleware.js";

const route = Router();

// Todas las rutas de pedidos requieren autenticación
route.use(verificarToken);

// Cliente: crear un pedido
route.post("/", verificarRol("cliente"), crearPedido);

// Cliente: ver sus propios pedidos
route.get("/mis-pedidos", verificarRol("cliente"), obtenerMisPedidos);

// Cocina / Admin: ver todos los pedidos
route.get("/", verificarRol("cocina", "admin"), obtenerPedidos);

// Cocina / Admin: cambiar estado de un pedido
route.put("/:id/estado", verificarRol("cocina", "admin"), actualizarEstadoPedido);

// Admin: eliminar pedido
route.delete("/:id", verificarRol("admin"), eliminarPedido);

export default route;
