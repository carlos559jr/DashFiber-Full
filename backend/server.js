const express = require('express');
const cors = require('cors');
const axios = require('axios');
require('dotenv').config();
const { Pool } = require('pg');
const FormData = require('form-data');

const app = express();
app.use(express.json());
app.use(cors());

const WISP_API_TOKEN = "LV4cqkWk.Q75LCb5TdjjavsjU4Kth0Nqem20Ki27c";
const WISP_CLIENTES_URL = "https://api.wisphub.app/api/instalaciones/";
const WISP_CLIENTES = "https://api.wisphub.app/api/clientes/";
const WISP_TICKETS_URL = "https://api.wisphub.app/api/tickets/";
const WISP_FORMAS_PAGO_URL = "https://api.wisphub.app/api/formas-de-pago/";
const WISP_FACTURAS_URL = "https://api.wisphub.app/api/facturas/";

app.get('/api/wisphub/portal-cliente/:cedula', async (req, res) => {
    try {
        const cedulaBuscada = String(req.params.cedula || '').trim();
        if (!cedulaBuscada) {
            return res.status(400).json({ success: false, message: 'Ingrese una cédula válida.' });
        }

        const headers = {
            'Authorization': `Api-Key ${WISP_API_TOKEN}`,
            'Content-Type': 'application/json'
        };

        // 1. Buscar cliente por cédula en WispHub
        const clienteResp = await axios.get(WISP_CLIENTES, {
            params: { limit: 100, offset: 0, cedula: cedulaBuscada },
            headers
        });

        const rawClientes = clienteResp.data.results || clienteResp.data.data || clienteResp.data || [];
        const listaClientes = Array.isArray(rawClientes) ? rawClientes : [];

        const cliente = listaClientes.find((c) => {
            const doc = String(c.cedula || c.identificacion || c.documento || c.nit || '').trim();
            return doc === cedulaBuscada;
        });

        if (!cliente) {
            return res.status(404).json({
                success: false,
                message: `No se encontró ningún cliente con la cédula ${cedulaBuscada}.`
            });
        }

        const idServicio = cliente.id_servicio || cliente.servicio || cliente.id;

        // 2. Consultar saldo y url_pago directo usando el id_servicio
        let saldoInfo = null;
        if (idServicio) {
            try {
                const saldoResp = await axios.get(
                    `https://api.wisphub.app/api/clientes/${encodeURIComponent(idServicio)}/saldo/`,
                    {
                        params: { short_url: 'true' },
                        headers
                    }
                );
                saldoInfo = saldoResp.data || null;
            } catch (saldoErr) {
                console.warn(`No se pudo consultar saldo para servicio ${idServicio}:`, saldoErr.response?.data || saldoErr.message);
            }
        }

        const rawUrlPago = saldoInfo?.url_pago || null;
        const urlPagoNormalizada = rawUrlPago
            ? (rawUrlPago.startsWith('http://') || rawUrlPago.startsWith('https://')
                ? rawUrlPago
                : `https://${rawUrlPago}`)
            : null;

        // 3. Traer formas de pago
        const formasResp = await axios.get(WISP_FORMAS_PAGO_URL, {
            params: { limit: 100, offset: 0 },
            headers
        });

        const rawFormas = formasResp.data.results || formasResp.data.data || formasResp.data || [];

        res.json({
            success: true,
            cliente: {
                id_servicio: idServicio,
                nombre: saldoInfo?.nombre || cliente.nombre || cliente.nombre_completo || 'Sin nombre',
                cedula: String(cliente.cedula || cliente.identificacion || cedulaBuscada),
                email: cliente.email || cliente.correo || '',
                telefono: cliente.telefono || cliente.celular || '',
                direccion: cliente.direccion || '',
                estado: saldoInfo?.estado || cliente.estado || 'Activo',
                plan: cliente.plan_internet?.nombre || cliente.plan || 'Servicio Internet',
                precio_plan: Number(cliente.precio_plan ?? cliente.plan_internet?.precio ?? cliente.costo ?? 0),
                saldo: Number(saldoInfo?.saldo ?? cliente.saldo ?? cliente.deuda ?? 0),
                url_pago: urlPagoNormalizada
            },
            facturas: Array.isArray(saldoInfo?.facturas) ? saldoInfo.facturas : [],
            formasPago: Array.isArray(rawFormas) ? rawFormas : []
        });
    } catch (error) {
        console.error("Error en portal-cliente:", error.response?.data || error.message);
        res.status(error.response?.status || 500).json({
            success: false,
            message: 'Error al consultar la información del cliente en WispHub',
            detalle: error.response?.data || error.message
        });
    }
});


app.get('/api/wisphub/clientes/:id_servicio/saldo', async (req, res) => {
    try {
        const { id_servicio } = req.params;
        const shortUrl = req.query.short_url || 'true';

        const response = await axios.get(
            `https://api.wisphub.app/api/clientes/${encodeURIComponent(id_servicio)}/saldo/`,
            {
                params: { short_url: shortUrl },
                headers: {
                    'Authorization': `Api-Key ${WISP_API_TOKEN}`,
                    'Content-Type': 'application/json'
                }
            }
        );

        console.log(`Respuesta saldo servicio ${id_servicio}:`, response.data);

        res.json({
            success: true,
            data: response.data
        });
    } catch (error) {
        console.error("Error al consultar saldo WispHub:", error.response?.data || error.message);
        res.status(error.response?.status || 500).json({
            success: false,
            message: 'Error al consultar el saldo del servicio en WispHub',
            detalle: error.response?.data || error.message
        });
    }
});

// Ruta para probar y consultar las formas de pago en WispHub
app.get('/api/wisphub/formas-de-pago', async (req, res) => {
    try {
        const limit = req.query.limit || 100;
        const offset = req.query.offset || 0;

        const response = await axios.get(WISP_FORMAS_PAGO_URL, {
            params: { limit, offset },
            headers: {
                'Authorization': `Api-Key ${WISP_API_TOKEN}`,
                'Content-Type': 'application/json'
            }
        });

        console.log("Respuesta formas de pago WispHub:", response.data);

        const formasPago = response.data.results || response.data;
        res.json({
            success: true,
            count: response.data.count ?? (Array.isArray(formasPago) ? formasPago.length : 0),
            data: formasPago
        });
    } catch (error) {
        console.error("Error al consultar formas de pago:", error.response?.data || error.message);
        res.status(error.response?.status || 500).json({
            success: false,
            message: 'Error al consultar formas de pago en WispHub',
            detalle: error.response?.data || error.message
        });
    }
});

// Configuración de la base de datos PostgreSQL (Supabase)
const pool = new Pool({
    connectionString: 'postgresql://postgres.qtylomhtanzipwclbjoc:Aw96b610265420+@aws-0-us-east-2.pooler.supabase.com:5432/postgres',
    ssl: {
        rejectUnauthorized: false
    }
});

// Ruta raíz para evitar el error "Cannot GET /"
app.get('/', (req, res) => {
    res.send('Servidor de WispHub funcionando correctamente 🚀');
});

// Ruta para traer las instalaciones pendientes de WispHub
app.get('/api/wisphub/instalaciones', async (req, res) => {
    try {
        const response = await axios.get(WISP_CLIENTES_URL, {
            params: { limit: 50, offset: 0 },
            headers: { 
                'Authorization': `Api-Key ${WISP_API_TOKEN}`,
                'Content-Type': 'application/json'
            }
        });

        const clientes = response.data.results || response.data;

        const instalaciones = clientes.map(item => ({
            id: item.id_servicio || item.id,
            localidad: item.localidad || item.localidad_nombre || item.barrio || 'Sin barrio',
            direccion: item.direccion || 'Sin dirección',
            nombre: item.nombre || item.cliente?.nombre || 'Sin nombre',
            telefono: item.telefono || item.cliente?.telefono || 'Sin teléfono',
            tecnico: item.tecnico?.nombre || item.tecnico || 'Por asignar',
            fechaInstalacion: item.fecha_instalacion || item.fecha || 'Por programar'
        }));

        res.json({ success: true, data: instalaciones });
    } catch (error) {
        console.error("Error al consultar WispHub:", error.response?.data || error.message);
        res.status(500).json({ success: false, message: 'Error al conectar con WispHub' });
    }
});

// ==========================================
// 1. RUTA PARA CONSULTAR LOS TICKETS PENDIENTES
// ==========================================
app.get('/api/wisphub/tickets', async (req, res) => {
    try {
        // 1. Fecha de hoy (límite superior)
        const hoy = new Date();
        const anioHoy = hoy.getFullYear();
        const mesHoy = String(hoy.getMonth() + 1).padStart(2, '0');
        const diaHoy = String(hoy.getDate()).padStart(2, '0');
        const fechaFin = `${anioHoy}-${mesHoy}-${diaHoy}`;

        // 2. Fecha de hace exactamente 2 meses (límite inferior permitido por WispHub)
        const fechaHaceDosMeses = new Date();
        fechaHaceDosMeses.setMonth(fechaHaceDosMeses.getMonth() - 2);
        const anioAnt = fechaHaceDosMeses.getFullYear();
        const mesAnt = String(fechaHaceDosMeses.getMonth() + 1).padStart(2, '0');
        const diaAnt = String(fechaHaceDosMeses.getDate()).padStart(2, '0');
        const fechaInicio = `${anioAnt}-${mesAnt}-${diaAnt}`;

        const response = await axios.get(WISP_TICKETS_URL, {
            params: { 
                limit: 500, 
                offset: 0, 
                fecha_creacion_0: fechaInicio, // Desde hace 2 meses
                fecha_creacion_1: fechaFin     // Hasta hoy
            },
            headers: { 
                'Authorization': `Api-Key ${WISP_API_TOKEN}`,
                'Content-Type': 'application/json'
            }
        });

        const listaTickets = response.data.results || response.data;

        const ticketsNuevos = (Array.isArray(listaTickets) ? listaTickets : []).filter(item => {
            const estado = (item.estado || '').toLowerCase();
            return estado === 'nuevo' || estado === 'pendiente' || estado === 'abierto';
        });

        const ticketsFormateados = ticketsNuevos.map(item => ({
            id: item.id_ticket || item.id,
            localidad: (item.servicio?.localidad || item.localidad || 'SIN BARRIO').toUpperCase(),
            direccion: (item.servicio?.direccion || item.direccion || 'SIN DIRECCIÓN').toUpperCase(),
            nombre: (item.servicio?.nombre || item.nombre || 'SIN NOMBRE').toUpperCase(),
            telefono: item.servicio?.telefono || item.telefono || 'SIN TELÉFONO',
            asunto: (item.asunto || item.titulo || 'SOPORTE / TICKET').toUpperCase(),
            tecnico: (item.tecnico || 'POR ASIGNAR').toUpperCase(),
            fechaTicket: formatearFecha(item.fecha_estimada_inicio || item.fecha_creacion)
        }));

        res.json({ success: true, data: ticketsFormateados });

    } catch (error) {
        console.error("Error al consultar tickets en WispHub:", error.response?.data || error.message);
        res.status(500).json({ success: false, message: 'Error al conectar con WispHub para obtener tickets' });
    }
});

// Ruta para traer los clientes de WispHub con filtrado inteligente por nombre completo
app.get('/api/wisphub/clientes', async (req, res) => {
    try {
        const buscar = (req.query.q || '').trim(); 
        if (!buscar) {
            return res.json({ success: true, data: [] });
        }

        const partes = buscar.split(/\s+/);
        const terminoPrincipal = partes[0]; 

        const [resNombre, resApellido] = await Promise.all([
            axios.get(WISP_CLIENTES, {
                params: { limit: 500, nombre__contains: terminoPrincipal },
                headers: { 'Authorization': `Api-Key ${WISP_API_TOKEN}`, 'Content-Type': 'application/json' }
            }).catch(() => ({ data: [] })),
            
            axios.get(WISP_CLIENTES, {
                params: { limit: 500, apellido__contains: terminoPrincipal },
                headers: { 'Authorization': `Api-Key ${WISP_API_TOKEN}`, 'Content-Type': 'application/json' }
            }).catch(() => ({ data: [] }))
        ]);

        const listaNombre = resNombre.data.results || resNombre.data || [];
        const listaApellido = resApellido.data.results || resApellido.data || [];

        const todosLosClientes = [...listaNombre, ...listaApellido];

        const clientesFiltrados = todosLosClientes.filter(cli => {
            const nombre = (cli.nombre || cli.nombres || '').toLowerCase();
            const apellido = (cli.apellido || cli.apellidos || '').toLowerCase();
            const completo = `${nombre} ${apellido}`;
            
            return partes.every(part => completo.includes(part.toLowerCase()));
        });

        const mapaClientes = new Map();
        clientesFiltrados.forEach((cli) => {
            const identificadorUnico = cli.id || cli.id_cliente || cli.id_servicio || JSON.stringify(cli);
            mapaClientes.set(identificadorUnico, cli);
        });

        const clientesFinales = Array.from(mapaClientes.values());

        res.json({ success: true, data: clientesFinales });

    } catch (error) {
        res.status(500).json({ success: false, error: 'Error al consultar clientes' });
    }
});

// ==========================================
// FUNCIÓN AUXILIAR CENTRALIZADA PARA WISPHUB
// ==========================================
const ejecutarCierreEnWispHub = async (idTicket) => {
    const urlRespuesta = `https://api.wisphub.app/api/tickets/${idTicket}/respuesta/`;
    
    const formData = new FormData();
    formData.append('ticket-estado', '4');    // 4 = Cerrado
    formData.append('ticket-prioridad', '2'); // 2 = Normal
    formData.append('respuesta', 'REALIZADO'); // Texto de respuesta

    return await axios.post(urlRespuesta, formData, {
        headers: { 
            'Authorization': `Api-Key ${WISP_API_TOKEN}`,
            ...formData.getHeaders()
        }
    });
};

// ==========================================
// 2. RUTA PARA CERRAR TICKET DIRECTAMENTE
// ==========================================
app.post('/api/wisphub/cerrar-ticket', async (req, res) => {
    try {
        const { id_ticket_wisphub } = req.body;
        
        if (!id_ticket_wisphub) {
            return res.status(400).json({ success: false, message: 'No se proporcionó el ID del ticket.' });
        }

        const respuestaWisp = await ejecutarCierreEnWispHub(id_ticket_wisphub);

        res.json({ success: true, message: `Ticket #${id_ticket_wisphub} cerrado con éxito.`, data: respuestaWisp.data });
    } catch (error) {
        console.error("Error al cerrar ticket en WispHub:", error.response?.data || error.message);
        res.status(500).json({ success: false, message: 'Error al conectar con WispHub.' });
    }
});

// Función auxiliar para transformar fechas
const formatearFecha = (fechaStr) => {
    if (!fechaStr) return 'POR PROGRAMAR';
    
    const partes = fechaStr.split(' ');
    if (partes.length > 0) {
        const fechaPartes = partes[0].split('/');
        if (fechaPartes.length === 3) {
            const [mes, dia, anio] = fechaPartes;
            return `${dia}/${mes}/${anio} ${partes[1] || ''}`.trim();
        }
        
        if (fechaStr.includes('T')) {
            const fechaIso = new Date(fechaStr);
            if (!isNaN(fechaIso.getTime())) {
                const dia = String(fechaIso.getDate()).padStart(2, '0');
                const mes = String(fechaIso.getMonth() + 1).padStart(2, '0');
                const anio = fechaIso.getFullYear();
                const hora = fechaIso.toTimeString().split(' ')[0];
                return `${dia}-${mes}-${anio} ${hora}`;
            }
        }
    }
    return fechaStr;
};

// Ruta para obtener el cronograma
app.get('/api/cronograma', async (req, res) => {
    try {
        const { fecha } = req.query;
        let query = 'SELECT * FROM cronograma_actividades';
        let values = [];

        if (fecha) {
            query += ' WHERE fecha::text LIKE $1';
            values.push(`${fecha}%`);
        }

        query += ' ORDER BY prioridad ASC, fecha DESC, id DESC';

        const { rows } = await pool.query(query, values);
        res.json({ success: true, data: rows });
    } catch (error) {
        console.error("Error al consultar cronograma:", error);
        res.status(500).json({ success: false, message: 'Error al obtener los datos del cronograma' });
    }
});

// Ruta para crear una nueva actividad
app.post('/api/cronograma', async (req, res) => {
    try {
        const { fecha, tipo, zona, direccion, nombre_cliente, telefono, descripcion, asignado_a, prioridad, estado, id_ticket_wisphub } = req.body;
        
        const query = `
            INSERT INTO cronograma_actividades (fecha, tipo, zona, direccion, nombre_cliente, telefono, descripcion, asignado_a, prioridad, estado, id_ticket_wisphub) 
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) 
            RETURNING *;
        `;
        
        const values = [
            fecha, 
            tipo, 
            zona, 
            direccion, 
            nombre_cliente, 
            telefono, 
            descripcion, 
            asignado_a, 
            prioridad || 0,
            estado || 'PENDIENTE',
            id_ticket_wisphub
        ];
        
        const { rows } = await pool.query(query, values);
        res.json({ success: true, message: 'Actividad registrada con éxito', data: rows[0] });
    } catch (error) {
        console.error("Error al guardar actividad:", error);
        res.status(500).json({ success: false, message: 'Error al registrar la actividad' });
    }
});

// Ruta para actualizar una actividad general (edición completa)
app.put('/api/cronograma/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { fecha, tipo, zona, direccion, nombre_cliente, telefono, descripcion, asignado_a, prioridad, estado, id_ticket_wisphub } = req.body;
        
        const query = `
            UPDATE cronograma_actividades 
            SET fecha = $1, tipo = $2, zona = $3, direccion = $4, nombre_cliente = $5, telefono = $6, descripcion = $7, asignado_a = $8, prioridad = $9, estado = $10,
                id_ticket_wisphub = COALESCE($11, id_ticket_wisphub)
            WHERE id = $12
            RETURNING *;
        `;
        
        const values = [
            fecha, tipo, zona, direccion, nombre_cliente, telefono, descripcion, asignado_a, 
            prioridad || 0, 
            estado || 'PENDIENTE', 
            id_ticket_wisphub || null,
            id
        ];
        
        const { rows } = await pool.query(query, values);

        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Actividad no encontrada' });
        }

        res.json({ success: true, message: 'Actividad actualizada con éxito', data: rows[0] });
    } catch (error) {
        console.error("Error al actualizar actividad:", error);
        res.status(500).json({ success: false, message: 'Error al actualizar la actividad' });
    }
});

// RUTA PUT: Actualiza estado, fecha, adjunta comentario de pospuesto y cierra el ticket en WispHub si aplica
app.put('/api/cronograma/:id/estado', async (req, res) => {
    try {
        const { id } = req.params;
        const { estado, nuevaFecha, comentario } = req.body;

        let query;
        let values;

        if (nuevaFecha) {
            query = `
                UPDATE cronograma_actividades 
                SET estado = $1, 
                    fecha = $2, 
                    descripcion = CASE 
                        WHEN $3 <> '' AND descripcion IS NOT NULL AND descripcion <> '' 
                        THEN descripcion || ' | Pospuesto: ' || $3 
                        WHEN $3 <> '' 
                        THEN 'Pospuesto: ' || $3 
                        ELSE descripcion 
                    END
                WHERE id = $4 
                RETURNING *;
            `;
            values = [estado, nuevaFecha, comentario || '', id];
        } else {
            query = `
                UPDATE cronograma_actividades 
                SET estado = $1 
                WHERE id = $2 
                RETURNING *;
            `;
            values = [estado, id];
        }

        const { rows } = await pool.query(query, values);

        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Actividad no encontrada' });
        }

        const actividadActualizada = rows[0];

        const estadoUpper = (estado || '').toUpperCase();
        if (estadoUpper === 'REALIZADO' && actividadActualizada.id_ticket_wisphub) {
            try {
                await ejecutarCierreEnWispHub(actividadActualizada.id_ticket_wisphub);
            } catch (wispError) {
                console.error("Error al cerrar ticket en WispHub:", wispError.response?.data || wispError.message);
            }
        }

        res.json({ success: true, message: 'Estado y fecha actualizados correctamente', data: actividadActualizada });
    } catch (error) {
        console.error("Error al actualizar estado:", error);
        res.status(500).json({ success: false, message: 'Error al actualizar el estado' });
    }
});

// Ruta para eliminar una actividad
app.delete('/api/cronograma/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const result = await pool.query('DELETE FROM cronograma_actividades WHERE id = $1', [id]);
        
        if (result.rowCount === 0) {
            return res.status(404).json({ success: false, message: 'Actividad no encontrada' });
        }

        res.json({ success: true, message: 'Actividad eliminada con éxito' });
    } catch (error) {
        console.error("Error al eliminar actividad:", error);
        res.status(500).json({ success: false, message: 'Error al eliminar la actividad' });
    }
});

const PORT = process.env.PORT || 10000; 
app.listen(PORT, () => {
  console.log(`Backend corriendo en puerto ${PORT}`);
});