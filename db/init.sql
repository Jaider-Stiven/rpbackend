-- ==========================================================
-- FoodExpress - Esquema inicial de la base de datos
-- Este script se ejecuta automáticamente la primera vez que
-- arranca el contenedor de MySQL (volumen vacío).
-- ==========================================================

-- El cliente mysql del contenedor usa latin1 por defecto.
-- Sin esta línea, la "ñ" de "contraseña" se guarda mal.
SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS foodexpressdb
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE foodexpressdb;

CREATE TABLE IF NOT EXISTS usuarios (
    id INT AUTO_INCREMENT PRIMARY KEY,
    usuario VARCHAR(100) NOT NULL UNIQUE,
    `contraseña` VARCHAR(255) NOT NULL
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
