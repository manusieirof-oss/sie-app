# El proyecto final · hoja de ruta (diciembre 2026)

Qué queremos que llegue a ser SIE y en qué orden se hace. Es la «cumbre»: todo lo que se
desarrolla tiene que ir hacia aquí. Si dudas de si algo encaja, mira este documento.

---

## 1. La idea

Una app que **mejora el servicio de un centro** (no solo el entreno en la sala) y que,
además, sirve a cualquiera para entrenar y a otros profesionales para trabajar.

### Lado del usuario
- **A · Cliente de un centro.** Ve sus clases, lo que ha hecho, su progreso, sus molestias,
  sus tests, sus cromos. Es la app que ya usan los clientes de nuestro centro.
- **B · Cualquier persona (gratis).** Se crea su propio entreno con la biblioteca. Si su
  centro usa la app, se vincula y le aparece también lo del centro.
- **C · Entreno a distancia (de pago, lo cobra el centro).** Programa y seguimiento para
  quien no viene al centro, o viene y además entrena fuera.

### Lado del profesional
- **Invitado (gratis).** Recibe el enlace que le manda el cliente: ve su entreno, lo que
  tiene que mejorar y su historial. Más adelante, puede **escribir**: comentar la terapia,
  mandar protocolos cerrados o indicaciones sencillas («ejercicios de flexión de cadera»),
  que al cliente le salen en su app con el nombre del profesional.
- **Pro (de pago).** Además, prepara las sesiones y la programación del cliente, sigue su
  evolución y sube sus propios vídeos de ejercicios a la biblioteca.
- **Negocio.** Todo SIE: agenda, taller, valoraciones, tests, VALD, cámara, finanzas…

---

## 2. La clave técnica

Hoy SIE es **de un solo centro**: un cliente es un paciente de nuestro centro y los ajustes
y las tablas son únicos. Para B, Pro y Negocio hay que separar **persona**, **centro** y
**profesional**, con permisos entre ellos (*multi-centro*). Es la obra gorda.
A y C funcionan sobre lo que ya hay y no la necesitan.

---

## 3. Estado (estimación, diciembre 2026)

| Parte | Hecho | Lo que falta |
|---|---|---|
| A · Cliente del centro | ~90 % | Hecho en dic.: autovalorarse con la cámara, Novedades y Mensajes, recaída, Progreso en dos pestañas. Falta: esfuerzo de la sesión y RIR por ejercicio (lo ve el centro en grande), Novedades de un entreno con su detalle dentro, avisos al móvil fiables, pulir Entreno |
| C · A distancia | ~40 % | Cobro online, programa semanal, feedback por vídeo |
| B · Usuario libre | ~25 % | Registro abierto, entreno propio completo, vincularse a un centro con código |
| Profesional invitado | ~20 % | Hoy solo lee; falta cuenta propia y poder escribir |
| Pro de pago | ~10 % | Las herramientas existen dentro de SIE pero no para gente de fuera |
| Negocio | ~60 % como producto | Muy completo para nuestro centro; falta multi-centro, alta y cobro automáticos, soporte |

Lo más fuerte: la lógica de entrenamiento y readaptación (tests, VALD, cámara, generador
de sesiones, biblioteca etiquetada).

---

## 4. Orden de trabajo

1. **Terminar A** en nuestro centro y medir si los clientes la usan. ← *en esto estamos*
2. **C de pago** para nuestro centro: cobro con tarjeta, programa, seguimiento.
3. **Profesional invitado que escribe:** el enlace pasa a ser una cuenta gratis.
4. **Multi-centro** (obra gorda).
5. **Usuario libre (B).**
6. **Pro y Negocio a la venta:** alta y suscripción solas, vídeos propios, soporte.
   Legal: son **datos de salud** (categoría especial del RGPD) → contrato de encargado de
   tratamiento, registro de actividades y, probablemente, evaluación de impacto.

---

## 5. Precios de referencia (consultados en diciembre 2026)

- Trainerize: gratis 1 cliente; Pro ~23–225 $/mes según clientes; Studio ~248–275 $/mes por local.
- Harbiz (España): desde 19 €/mes (14 € anual) hasta 5 clientes, sin IVA.
- TrueCoach 20–107 $/mes · My PT Hub ~59 €/mes ilimitado.
- Physitrack (fisios): ~24 $/profesional/mes; con historia clínica, ~60 $.
- Gestión de centros: Mindbody desde 79–99 $, Glofox ~99 $, Virtuagym desde 29 $/mes.

**Propuesta orientativa** (validar con 5–10 centros parecidos):
Invitado gratis · Pro 19–29 €/mes · Negocio 79–149 €/mes por centro (+ por profesional) ·
usuario libre gratis con premium 4–8 €/mes · a distancia: lo cobra cada centro a su precio.

---

## 6. Riesgos

- Un solo desarrollador: multi-centro y soporte a otros centros multiplican el trabajo.
- Datos de salud: cuidado legal desde el primer cliente de fuera.
- Competencia grande; el nicho más claro son los centros de entrenamiento y readaptación en España.
