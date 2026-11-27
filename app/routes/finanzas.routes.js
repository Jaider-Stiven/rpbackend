import { Router } from "express";
import {
    obtenerTarifas,
    actualizarTarifas,
    obtenerTransacciones,
    actualizarEstadoPago,
    obtenerReporteFinanciero
} from "../controllers/finanzas.controllers.js";
import { verificarToken } from "../middlewares/auth.middleware.js";
import { verificarRol } from "../middlewares/roles.middleware.js";

const route = Router();

// Tarifa pública para que el menú del cliente calcule envíos dinámicamente
route.get("/tarifas", obtenerTarifas);

// Rutas administrativas financieras
route.put("/tarifas", verificarToken, verificarRol("admin"), actualizarTarifas);
route.get("/transacciones", verificarToken, verificarRol("admin"), obtenerTransacciones);
route.patch("/transacciones/:id/pago", verificarToken, verificarRol("admin"), actualizarEstadoPago);
route.get("/reporte", verificarToken, verificarRol("admin"), obtenerReporteFinanciero);

export default route;
