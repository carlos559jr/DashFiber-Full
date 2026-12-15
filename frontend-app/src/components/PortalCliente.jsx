import React, { useState } from 'react';
import axios from 'axios';

const COBRANET_PAY_LINK = "https://app.refacil.co/refacilpay/payLink/169/40e911e0-f7df-11f1-a7dc-a76036fc2af3";
const WISPHUB_PORTAL_FALLBACK_URL = "https://clientes.portalinternet.app/saldo/fiber-fast-connection/factura/";

export default function PortalCliente() {
  const [cedula, setCedula] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [datosCliente, setDatosCliente] = useState(null);
  const [facturas, setFacturas] = useState([]);
  const [formasPago, setFormasPago] = useState([]);
  const [facturaSeleccionada, setFacturaSeleccionada] = useState(null);
  const [metodoSeleccionado, setMetodoSeleccionado] = useState(null);
  const [mostrarInstruccionesManual, setMostrarInstruccionesManual] = useState(false);

  const consultarPorCedula = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setDatosCliente(null);
    setMostrarInstruccionesManual(false);

    try {
      const res = await axios.get(
        `https://dashfiber-backend.onrender.com/api/wisphub/portal-cliente/${encodeURIComponent(cedula.trim())}`
      );
      if (res.data.success) {
        setDatosCliente(res.data.cliente);
        setFacturas(res.data.facturas || []);
        setFormasPago(res.data.formasPago || []);

        if (res.data.facturas && res.data.facturas.length > 0) {
          setFacturaSeleccionada(res.data.facturas[0]);
        } else {
          setFacturaSeleccionada(null);
        }

        const cobranet = (res.data.formasPago || []).find(
          (m) => (m.nombre || '').toLowerCase().includes('cobranet')
        );
        setMetodoSeleccionado(cobranet || (res.data.formasPago || [])[0] || null);
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'No se pudo consultar la cédula. Verifica el número e intenta de nuevo.'
      );
    } finally {
      setLoading(false);
    }
  };

  const montoAPagar = facturaSeleccionada
    ? Number(facturaSeleccionada.total || 0)
    : Number(
        datosCliente?.saldo > 0
          ? datosCliente.saldo
          : (datosCliente?.precio_plan || 0)
      );

  const normalizarUrl = (url) => {
    if (!url) return null;
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    return `https://${url}`;
  };

  const resolverUrlPasarela = (nombreMetodo) => {
    const linkFactura =
      facturaSeleccionada?.url_pago ||
      facturaSeleccionada?.link_pago ||
      facturaSeleccionada?.pay_link;
    if (linkFactura) return normalizarUrl(linkFactura);

    if (datosCliente?.url_pago) {
      return normalizarUrl(datosCliente.url_pago);
    }

    if (nombreMetodo.includes('cobranet') && COBRANET_PAY_LINK) {
      return normalizarUrl(COBRANET_PAY_LINK);
    }

    return WISPHUB_PORTAL_FALLBACK_URL;
  };

  const handlePagar = () => {
    if (!metodoSeleccionado || !datosCliente) return;

    const nombreMetodo = (metodoSeleccionado.nombre || '').toLowerCase();

    if (nombreMetodo.includes('cobranet') || nombreMetodo.includes('wompi')) {
      window.open(resolverUrlPasarela(nombreMetodo), '_blank', 'noopener,noreferrer');
      return;
    }

    setMostrarInstruccionesManual(true);
  };

  const reiniciarConsulta = () => {
    setDatosCliente(null);
    setFacturas([]);
    setFacturaSeleccionada(null);
    setMetodoSeleccionado(null);
    setMostrarInstruccionesManual(false);
    setError('');
  };

  return (
    <div style={{ maxWidth: '960px', margin: '30px auto', padding: '20px', fontFamily: 'sans-serif' }}>
      <div style={{ background: '#fff', borderRadius: '12px', padding: '28px', boxShadow: '0 4px 20px rgba(0,0,0,0.08)' }}>
        <h2 style={{ margin: '0 0 6px 0', color: '#1a202c' }}>⚡ Portal de Pagos - FiberFast</h2>
        <p style={{ margin: '0 0 24px 0', color: '#718096', fontSize: '14px' }}>
          Consulta tus datos y realiza el pago de tu servicio en línea de forma rápida y segura.
        </p>

        {/* PASO 1: CONSULTA POR CÉDULA */}
        {!datosCliente && (
          <form onSubmit={consultarPorCedula} style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <input
              type="text"
              placeholder="Ingresa tu número de cédula..."
              value={cedula}
              onChange={(e) => setCedula(e.target.value)}
              required
              style={{
                flex: 1,
                minWidth: '240px',
                padding: '12px 16px',
                borderRadius: '8px',
                border: '1px solid #cbd5e0',
                fontSize: '15px'
              }}
            />
            <button
              type="submit"
              disabled={loading}
              style={{
                background: '#00b4d8',
                color: '#fff',
                border: 'none',
                padding: '12px 24px',
                borderRadius: '8px',
                fontWeight: 'bold',
                fontSize: '15px',
                cursor: 'pointer'
              }}
            >
              {loading ? 'Consultando...' : '🔍 Consultar'}
            </button>
          </form>
        )}

        {error && (
          <div
            style={{
              marginTop: '16px',
              padding: '12px',
              background: '#fed7d7',
              color: '#9b2c2c',
              borderRadius: '8px',
              fontSize: '14px'
            }}
          >
            {error}
          </div>
        )}

        {/* PASO 2: RESUMEN DE PAGO Y SELECCIÓN DE MÉTODO */}
        {datosCliente && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
              gap: '24px',
              marginTop: '10px'
            }}
          >
            {/* COLUMNA IZQUIERDA: MÉTODOS DE PAGO */}
            <div>
              <h3 style={{ fontSize: '16px', marginBottom: '12px', color: '#2d3748' }}>
                1. Selecciona tu forma de pago
              </h3>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {formasPago.map((metodo) => {
                  const activo = metodoSeleccionado?.id === metodo.id;
                  return (
                    <div
                      key={metodo.id}
                      onClick={() => {
                        setMetodoSeleccionado(metodo);
                        setMostrarInstruccionesManual(false);
                      }}
                      style={{
                        padding: '14px 16px',
                        borderRadius: '8px',
                        border: activo ? '2px solid #00b4d8' : '1px solid #e2e8f0',
                        background: activo ? '#ebf8ff' : '#fff',
                        cursor: 'pointer',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center'
                      }}
                    >
                      <span style={{ fontWeight: 'bold', color: '#2d3748', fontSize: '14px' }}>
                        {metodo.nombre}
                      </span>
                      <input type="radio" checked={activo} readOnly />
                    </div>
                  );
                })}
              </div>

              {mostrarInstruccionesManual && metodoSeleccionado && (
                <div
                  style={{
                    marginTop: '16px',
                    padding: '14px',
                    background: '#fefcbf',
                    border: '1px solid #ecc94b',
                    borderRadius: '8px',
                    fontSize: '13px',
                    color: '#744210'
                  }}
                >
                  <strong>Instrucciones para {metodoSeleccionado.nombre}:</strong>
                  <p style={{ margin: '6px 0 0 0' }}>
                    {montoAPagar > 0 && (
                      <>
                        Realiza el pago por <b>${montoAPagar.toLocaleString('es-CO')}</b> y{' '}
                      </>
                    )}
                    envía tu comprobante al WhatsApp oficial de FiberFast (<b>+57 304 461 4193</b>)
                    indicando tu cédula <b>{datosCliente.cedula}</b>.
                  </p>
                </div>
              )}

              <div style={{ display: 'flex', gap: '12px', marginTop: '20px' }}>
                <button
                  type="button"
                  onClick={reiniciarConsulta}
                  style={{
                    padding: '10px 18px',
                    background: '#edf2f7',
                    color: '#4a5568',
                    border: 'none',
                    borderRadius: '8px',
                    fontWeight: 'bold',
                    cursor: 'pointer'
                  }}
                >
                  ← Regresar
                </button>
                <button
                  type="button"
                  onClick={handlePagar}
                  disabled={!metodoSeleccionado}
                  style={{
                    flex: 1,
                    padding: '10px 20px',
                    background: '#38a169',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '8px',
                    fontWeight: 'bold',
                    fontSize: '15px',
                    cursor: 'pointer'
                  }}
                >
                  💳 Pagar Ahora
                </button>
              </div>
            </div>

            {/* COLUMNA DERECHA: RESUMEN DE PAGO */}
            <div
              style={{
                background: '#f8fafc',
                padding: '20px',
                borderRadius: '10px',
                border: '1px solid #e2e8f0'
              }}
            >
              <h3
                style={{
                  fontSize: '16px',
                  margin: '0 0 14px 0',
                  color: '#2d3748',
                  borderBottom: '1px solid #e2e8f0',
                  paddingBottom: '8px'
                }}
              >
                🧾 Resumen de Pago
              </h3>
              <div
                style={{
                  fontSize: '13px',
                  color: '#4a5568',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px'
                }}
              >
                <div><strong>Titular:</strong> {datosCliente.nombre}</div>
                <div><strong>Cédula:</strong> {datosCliente.cedula}</div>
                <div><strong>Correo:</strong> {datosCliente.email || 'No registrado'}</div>
                <div><strong>Dirección:</strong> {datosCliente.direccion}</div>
                {datosCliente.plan && <div><strong>Servicio:</strong> {datosCliente.plan}</div>}

                {facturas.length > 1 && (
                  <div style={{ marginTop: '8px' }}>
                    <label style={{ fontWeight: 'bold', display: 'block', marginBottom: '4px' }}>
                      Seleccionar Factura:
                    </label>
                    <select
                      value={facturaSeleccionada?.id_factura || ''}
                      onChange={(e) => {
                        const f = facturas.find(
                          (item) => String(item.id_factura) === e.target.value
                        );
                        setFacturaSeleccionada(f || null);
                      }}
                      style={{
                        width: '100%',
                        padding: '6px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e0'
                      }}
                    >
                      {facturas.map((f) => (
                        <option key={f.id_factura} value={f.id_factura}>
                          Factura #{f.folio} - Vence: {f.fecha_vencimiento}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {montoAPagar > 0 && (
                  <div
                    style={{
                      marginTop: '12px',
                      paddingTop: '12px',
                      borderTop: '1px dashed #cbd5e0'
                    }}
                  >
                    {facturaSeleccionada && (
                      <>
                        <div><strong>Factura N°:</strong> {facturaSeleccionada.folio}</div>
                        <div><strong>Vencimiento:</strong> {facturaSeleccionada.fecha_vencimiento}</div>
                      </>
                    )}
                    <div
                      style={{
                        fontSize: '20px',
                        fontWeight: 'bold',
                        color: '#1a202c',
                        marginTop: '10px'
                      }}
                    >
                      Total a pagar: ${montoAPagar.toLocaleString('es-CO')}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}