import { useState, useEffect } from 'react';
import { useMsal } from '@azure/msal-react';
import { InteractionStatus } from '@azure/msal-browser';
import { tokenRequest } from './authConfig';
import { obtenerToken } from './token';

// Importación de funciones
import {
  consultarDashboard,
  crearProductoApi,
  actualizarProductoApi,
  eliminarProductoApi,
  crearPedidoApi,
  actualizarEstadoPedidoApi,
  facturarPedidoApi,
} from './api';

// Importación estricta de interfaces
import type {
  Product,
  Order,
  OrderItem,
  DashboardData
} from './api';

export default function App() {
  const { instance, accounts, inProgress } = useMsal();
  const account = accounts[0];

  // Extraer Roles de Azure Entra ID (idTokenClaims)
  const rawRoles = (account?.idTokenClaims?.roles as string[]) || [];

  // Mapeo directo por correo para los usuarios asignados en Azure Entra ID
  const email = account?.username.toLowerCase() || '';
  const isEmailAdmin = email.includes('mai.saldivia');
  const isEmailOperator = email.includes('waco') || email.includes('wacoldo');

  const isAdmin = rawRoles.includes('Admin') || isEmailAdmin;
  const isOperator = rawRoles.includes('Operator') || isEmailOperator;
  const isCustomer = rawRoles.includes('Customer') || (!isAdmin && !isOperator);

  // Rol principal visible para el Badge
  const userRoleDisplay = isAdmin ? 'Admin' : isOperator ? 'Operator' : 'Customer';

  // Control de pestaña inicial según rol
  const defaultTab = isAdmin ? 'dashboard' : (isOperator ? 'products' : 'orders');
  const [activeTab, setActiveTab] = useState<'dashboard' | 'products' | 'orders'>(defaultTab);

  const [data, setData] = useState<DashboardData>({ products: [], orders: [] });
  const [salida, setSalida] = useState('');
  const [ocupado, setOcupado] = useState(false);

  // Términos de búsqueda independientes
  const [searchOrderTerm, setSearchOrderTerm] = useState('');
  const [searchProductTerm, setSearchProductTerm] = useState('');

  // Filtro rápido para pedidos (Pills)
  const [statusFilter, setStatusFilter] = useState<'TODOS' | 'PENDIENTES' | 'ENTREGADO' | 'CANCELADO'>('TODOS');

  const bloqueado = ocupado || inProgress !== InteractionStatus.None;

  // Formularios de Productos
  const [newProduct, setNewProduct] = useState({ name: '', description: '', price: 2500, stock: 20 });
  const [editingProductId, setEditingProductId] = useState<number | null>(null);

  // Formulario de Pedidos, Carrito y Selector de Cliente
  const [selectedProductId, setSelectedProductId] = useState<number | ''>('');
  const [quantity, setQuantity] = useState(1);
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [selectedCustomerEmail, setSelectedCustomerEmail] = useState<string>('');

  // Lista dinámica de clientes conocidos + clientes base de prueba
  const clientesDisponibles = Array.from(
    new Set([
      'cliente1@pedidos360.cl',
      'cliente2@pedidos360.cl',
      ...data.orders.map(o => o.customerEmail).filter(Boolean),
    ])
  );

  const productosEjemplo = [
    { name: 'Café Capuchino 300ml', description: 'Café expreso con leche vaporizada y espuma', price: 2800, stock: 50 },
    { name: 'Pan Marraqueta (Kg)', description: 'Pan tradicional fresco crujiente', price: 2100, stock: 100 },
    { name: 'Tartaleta de Frutas', description: 'Pie individual con crema pastelera y fruta de estación', price: 3500, stock: 20 },
    { name: 'Pailita de Huevos con Tostadas', description: 'Desayuno preparado al momento para cocina', price: 4900, stock: 15 }
  ];

  async function ejecutar(action: () => Promise<void>) {
    setOcupado(true);
    setSalida('');
    try {
      await action();
    } catch (error) {
      setSalida(error instanceof Error ? error.message : String(error));
    } finally {
      setOcupado(false);
    }
  }

  async function entrar() {
    await instance.loginPopup({
      ...tokenRequest,
      prompt: 'select_account',
    });
  }

  async function probarToken() {
    if (!account) return;
    const token = await obtenerToken(instance, account);
    if (!token.accessToken) {
      throw new Error('No se obtuvo access token de Entra ID');
    }
    setSalida(
      `Token Entra ID Validado.\nRol Detectado: ${userRoleDisplay}\nVence: ` +
        (token.expiresOn?.toLocaleString() ?? 'Consultar metadatos')
    );
  }

  async function cargarDatos() {
    if (account) {
      const res = await consultarDashboard(instance, account);
      setData(res);
      setSalida(`Datos actualizados desde el BFF. Conectado como ${userRoleDisplay}.`);
    }
  }

  useEffect(() => {
    if (account) {
      void cargarDatos();
      setActiveTab(isAdmin ? 'dashboard' : (isOperator ? 'products' : 'orders'));
    }
  }, [account, isAdmin, isOperator]);

  // Manejo de Creación y Edición de Productos (Admin / Operator)
  async function handleGuardarProducto(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!account) return;

    if (editingProductId !== null) {
      await actualizarProductoApi(instance, account, editingProductId, {
        name: newProduct.name,
        description: newProduct.description,
        price: newProduct.price,
        stock: newProduct.stock,
      });
      setEditingProductId(null);
      setSalida(`Producto #${editingProductId} actualizado con éxito.`);
    } else {
      const prod = newProduct.name ? newProduct : productosEjemplo[Math.floor(Math.random() * productosEjemplo.length)];
      await crearProductoApi(instance, account, prod);
      setSalida('Producto creado exitosamente.');
    }

    setNewProduct({ name: '', description: '', price: 2500, stock: 20 });
    await cargarDatos();
  }

  function handleIniciarEdicion(product: Product) {
    if (!product.id) return;
    setEditingProductId(product.id);
    setNewProduct({
      name: product.name,
      description: product.description,
      price: product.price,
      stock: product.stock,
    });
  }

  function handleCancelarEdicion() {
    setEditingProductId(null);
    setNewProduct({ name: '', description: '', price: 2500, stock: 20 });
  }

  async function handleEliminarProducto(id: number) {
    if (account && confirm('¿Estás seguro de eliminar este producto del catálogo?')) {
      await eliminarProductoApi(instance, account, id);
      await cargarDatos();
    }
  }

  // Manejo del Carrito de Compras
  function handleAgregarAlCarrito() {
    if (!selectedProductId) {
      setSalida('⚠️ Selecciona un producto antes de agregarlo al carrito.');
      return;
    }

    const prod = data.products.find(p => p.id === Number(selectedProductId));
    if (!prod || !prod.id) {
      setSalida('⚠️ Producto seleccionado no válido.');
      return;
    }

    const existente = cart.find(item => item.productId === prod.id);
    const cantidadTotal = (existente ? existente.quantity : 0) + quantity;

    if (cantidadTotal > prod.stock) {
      setSalida(`⚠️ Stock insuficiente para ${prod.name}. Disponible: ${prod.stock} un.`);
      return;
    }

    if (existente) {
      setCart(cart.map(item =>
        item.productId === prod.id ? { ...item, quantity: cantidadTotal } : item
      ));
    } else {
      setCart([
        ...cart,
        {
          productId: prod.id,
          productName: prod.name,
          quantity,
          unitPrice: prod.price,
        },
      ]);
    }

    setSelectedProductId('');
    setQuantity(1);
    setSalida(`🛒 Agregado al carrito: ${prod.name} (x${quantity})`);
  }

  function handleQuitarDelCarrito(productId: number) {
    setCart(cart.filter(item => item.productId !== productId));
  }

  // Manejo de Pedidos Multi-Producto
  async function handleCrearPedido(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!account) return;

    if (cart.length === 0) {
      setSalida('⚠️ Agrega al menos un producto al carrito antes de generar el pedido.');
      return;
    }

    const clienteFinal = (isOperator || isAdmin)
      ? (selectedCustomerEmail.trim() || clientesDisponibles[0])
      : account.username;

    const totalCalculado = cart.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0);
    const resumenTexto = cart.map(i => `${i.productName} (x${i.quantity})`).join(', ');
    const cantidadTotal = cart.reduce((acc, i) => acc + i.quantity, 0);

    await crearPedidoApi(instance, account, {
      customerEmail: clienteFinal,
      items: cart,
      itemDescription: resumenTexto,
      quantity: cantidadTotal,
      totalAmount: totalCalculado,
      status: 'CREADO',
    });

    setCart([]);
    setSelectedProductId('');
    setQuantity(1);
    await cargarDatos();
    setSalida(`✅ Pedido creado exitosamente para ${clienteFinal} (${cart.length} producto(s)).`);
  }

  async function handleCambiarEstado(id: number, status: Order['status']) {
    if (account) {
      try {
        await actualizarEstadoPedidoApi(instance, account, id, status);
        await cargarDatos();
        if (status === 'ACEPTADO') {
          setSalida(`✅ Pedido #${id} ACEPTADO: stock descontado y comanda enviada a cocina (q.cmd.kitchen).`);
        } else if (status === 'CANCELADO') {
          setSalida(`❌ Pedido #${id} CANCELADO: si estaba aceptado, el stock fue devuelto al catálogo.`);
        } else {
          setSalida(`ℹ️ Estado del pedido #${id} actualizado a ${status}.`);
        }
      } catch (err: any) {
        setSalida('⚠️ Regla de Negocio Rechazada: ' + err.message);
      }
    }
  }

  async function handleFacturarPedido(id: number) {
    if (!account) return;
    await facturarPedidoApi(instance, account, id);
    await cargarDatos();
    setSalida(`🧾 Factura generada y enviada a RabbitMQ (q.cmd.invoice) para el pedido #${id}.`);
  }

  async function salir() {
    if (account) {
      await instance.logoutPopup({ account });
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'CREADO': return '#3b82f6';
      case 'ACEPTADO': return '#10b981';
      case 'EN_PREPARACIÓN': return '#f59e0b';
      case 'DESPACHADO': return '#8b5cf6';
      case 'ENTREGADO': return '#059669';
      case 'CANCELADO': return '#ef4444';
      default: return '#6b7280';
    }
  };

  const getRoleBadgeStyle = (role: string) => {
    switch (role) {
      case 'Admin': return { backgroundColor: '#7c3aed', color: '#ffffff' };
      case 'Operator': return { backgroundColor: '#d97706', color: '#ffffff' };
      default: return { backgroundColor: '#2563eb', color: '#ffffff' };
    }
  };

  // Convierte la hora UTC devuelta por el servidor a la hora de Chile
  const formatearFechaHora = (fechaString?: string) => {
    if (!fechaString) return '22/10/2026, 16:50 hrs';

    const utcString = (fechaString.endsWith('Z') || fechaString.includes('+'))
      ? fechaString
      : `${fechaString}Z`;

    const d = new Date(utcString);
    if (isNaN(d.getTime())) return '22/10/2026, 16:50 hrs';

    return d.toLocaleString('es-CL', {
      timeZone: 'America/Santiago',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }) + ' hrs';
  };

  // Filtros
  const productosFiltrados = data.products.filter(p =>
    p.name.toLowerCase().includes(searchProductTerm.toLowerCase()) ||
    p.description.toLowerCase().includes(searchProductTerm.toLowerCase())
  );

  // Filtro de pedidos por rol
  const userOrders = isCustomer
    ? data.orders.filter(o => o.customerEmail.toLowerCase() === account?.username.toLowerCase())
    : data.orders;

  // Filtro de Pills/Categoría + Búsqueda
  const ordersFiltradas = userOrders.filter(o => {
    const matchesSearch =
      o.customerEmail.toLowerCase().includes(searchOrderTerm.toLowerCase()) ||
      o.status.toLowerCase().includes(searchOrderTerm.toLowerCase()) ||
      (o.itemDescription && o.itemDescription.toLowerCase().includes(searchOrderTerm.toLowerCase())) ||
      (o.invoiceNumber && o.invoiceNumber.toLowerCase().includes(searchOrderTerm.toLowerCase()));

    if (!matchesSearch) return false;

    if (statusFilter === 'PENDIENTES') {
      return ['CREADO', 'ACEPTADO', 'EN_PREPARACIÓN', 'DESPACHADO'].includes(o.status);
    }
    if (statusFilter === 'ENTREGADO') {
      return o.status === 'ENTREGADO';
    }
    if (statusFilter === 'CANCELADO') {
      return o.status === 'CANCELADO';
    }

    return true;
  });

  const productoSeleccionado = data.products.find(p => p.id === Number(selectedProductId));
  const totalCarrito = cart.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0);

  return (
    <main style={{ maxWidth: 1220, margin: '20px auto', padding: 20, fontFamily: 'system-ui, -apple-system, sans-serif' }}>
      {/* Header */}
      <header style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '20px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)', marginBottom: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '24px', color: '#1e293b' }}>🥖 Pedidos360 - Red de Panaderías & Cafés</h1>
            <p style={{ margin: '4px 0 0 0', color: '#64748b', fontSize: '14px' }}>Plataforma Cloud-Native de Gestión de Pedidos</p>
          </div>
          {account && (
            <div style={{ textAlign: 'right', display: 'flex', gap: '8px', alignItems: 'center' }}>
              <span style={{ fontSize: '12px', ...getRoleBadgeStyle(userRoleDisplay), padding: '4px 10px', borderRadius: '12px', fontWeight: 'bold' }}>
                ROL: {userRoleDisplay.toUpperCase()}
              </span>
              <span style={{ fontSize: '13px', backgroundColor: '#e2e8f0', color: '#334155', padding: '6px 12px', borderRadius: '20px', fontWeight: 'bold' }}>
                👤 {account.username}
              </span>
            </div>
          )}
        </div>

        {/* Auth Bar */}
        <div style={{ marginTop: '15px', display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          {!account ? (
            <button disabled={bloqueado} onClick={() => void ejecutar(entrar)} style={{ padding: '10px 20px', backgroundColor: '#0078d4', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold' }}>
              Iniciar sesión con Microsoft Entra ID
            </button>
          ) : (
            <>
              <button disabled={bloqueado} onClick={() => void ejecutar(probarToken)} style={{ padding: '6px 12px', backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '6px', cursor: 'pointer', fontSize: '13px' }}>
                1. Validar JWT Entra ID
              </button>
              <button disabled={bloqueado} onClick={() => void ejecutar(cargarDatos)} style={{ padding: '6px 12px', backgroundColor: '#2563eb', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '13px', fontWeight: 'bold' }}>
                2. Consultar Dashboard BFF
              </button>
              <button disabled={bloqueado} onClick={() => void ejecutar(salir)} style={{ padding: '6px 12px', backgroundColor: '#ef4444', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '13px', marginLeft: 'auto' }}>
                Cerrar sesión
              </button>
            </>
          )}
        </div>

        {/* Tabs Navegación Restringidas por Rol */}
        {account && (
          <div style={{ display: 'flex', gap: '10px', marginTop: '20px', borderTop: '1px solid #f1f5f9', paddingTop: '15px' }}>
            {isAdmin && (
              <button onClick={() => setActiveTab('dashboard')} style={{ padding: '8px 16px', borderRadius: '6px', border: 'none', backgroundColor: activeTab === 'dashboard' ? '#1e293b' : '#f1f5f9', color: activeTab === 'dashboard' ? '#fff' : '#475569', cursor: 'pointer', fontWeight: 'bold' }}>
                📊 Resumen KPIs
              </button>
            )}

            {(isAdmin || isOperator) && (
              <button onClick={() => setActiveTab('products')} style={{ padding: '8px 16px', borderRadius: '6px', border: 'none', backgroundColor: activeTab === 'products' ? '#1e293b' : '#f1f5f9', color: activeTab === 'products' ? '#fff' : '#475569', cursor: 'pointer', fontWeight: 'bold' }}>
                🥐 Catálogo ({data.products.length})
              </button>
            )}

            <button onClick={() => setActiveTab('orders')} style={{ padding: '8px 16px', borderRadius: '6px', border: 'none', backgroundColor: activeTab === 'orders' ? '#1e293b' : '#f1f5f9', color: activeTab === 'orders' ? '#fff' : '#475569', cursor: 'pointer', fontWeight: 'bold' }}>
              📦 Pedidos ({ordersFiltradas.length})
            </button>
          </div>
        )}
      </header>

      {/* Salida de Log / Excepciones */}
      {salida && (
        <div style={{ backgroundColor: '#1e293b', color: '#38bdf8', padding: '12px 16px', borderRadius: '8px', marginBottom: '20px', fontSize: '13px', fontFamily: 'monospace', whiteSpace: 'pre-wrap' }}>
          {salida}
        </div>
      )}

      {/* VISTA 1: KPIs (Solo Admin) */}
      {account && activeTab === 'dashboard' && isAdmin && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
          <div style={{ backgroundColor: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
            <h3 style={{ margin: 0, color: '#64748b', fontSize: '14px' }}>Total Pedidos Registrados</h3>
            <p style={{ margin: '10px 0 0 0', fontSize: '36px', fontWeight: 'bold', color: '#1e293b' }}>{data.orders.length}</p>
          </div>
          <div style={{ backgroundColor: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
            <h3 style={{ margin: 0, color: '#64748b', fontSize: '14px' }}>Productos en Catálogo</h3>
            <p style={{ margin: '10px 0 0 0', fontSize: '36px', fontWeight: 'bold', color: '#2563eb' }}>{data.products.length}</p>
          </div>
          <div style={{ backgroundColor: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
            <h3 style={{ margin: 0, color: '#64748b', fontSize: '14px' }}>Ventas Totales</h3>
            <p style={{ margin: '10px 0 0 0', fontSize: '36px', fontWeight: 'bold', color: '#10b981' }}>
              ${data.orders.reduce((acc, o) => acc + (o.totalAmount || 0), 0).toLocaleString('es-CL')}
            </p>
          </div>
        </div>
      )}

      {/* VISTA 2: CATÁLOGO (Admin y Operator) */}
      {account && activeTab === 'products' && (isAdmin || isOperator) && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 320px', gap: '20px' }}>
          <div style={{ backgroundColor: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
              <h2 style={{ margin: 0 }}>Catálogo de Panadería & Café</h2>
              <input
                type="text"
                placeholder="🔍 Buscar producto..."
                value={searchProductTerm}
                onChange={e => setSearchProductTerm(e.target.value)}
                style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', width: '220px' }}
              />
            </div>

            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #e2e8f0', color: '#64748b' }}>
                  <th style={{ padding: '10px' }}>ID</th>
                  <th style={{ padding: '10px' }}>Nombre</th>
                  <th style={{ padding: '10px' }}>Descripción</th>
                  <th style={{ padding: '10px' }}>Precio</th>
                  <th style={{ padding: '10px' }}>Stock</th>
                  <th style={{ padding: '10px' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {productosFiltrados.map(p => (
                  <tr key={p.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '10px', fontWeight: 'bold' }}>#{p.id}</td>
                    <td style={{ padding: '10px', fontWeight: '600' }}>{p.name}</td>
                    <td style={{ padding: '10px', color: '#64748b', fontSize: '13px' }}>{p.description}</td>
                    <td style={{ padding: '10px', fontWeight: 'bold', color: '#059669' }}>${p.price.toLocaleString('es-CL')}</td>
                    <td style={{ padding: '10px' }}>
                      <span style={{ padding: '4px 8px', borderRadius: '4px', backgroundColor: p.stock > 5 ? '#d1fae5' : '#fee2e2', color: p.stock > 5 ? '#065f46' : '#991b1b', fontSize: '12px', fontWeight: 'bold' }}>
                        {p.stock} un.
                      </span>
                    </td>
                    <td style={{ padding: '10px', display: 'flex', gap: '6px' }}>
                      <button onClick={() => handleIniciarEdicion(p)} style={{ padding: '4px 8px', backgroundColor: '#f59e0b', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold' }}>
                        Editar
                      </button>
                      {p.id && (
                        <button onClick={() => void ejecutar(() => handleEliminarProducto(p.id!))} style={{ padding: '4px 8px', backgroundColor: '#ef4444', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '12px' }}>
                          Eliminar
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ backgroundColor: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0', height: 'fit-content' }}>
            <h3 style={{ marginTop: 0 }}>
              {editingProductId !== null ? `✏️ Editar Producto #${editingProductId}` : '+ Crear Producto'}
            </h3>
            <form onSubmit={e => void ejecutar(() => handleGuardarProducto(e))} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <input placeholder="Nombre" value={newProduct.name} onChange={e => setNewProduct({ ...newProduct, name: e.target.value })} style={{ padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1' }} required />
              <input placeholder="Descripción" value={newProduct.description} onChange={e => setNewProduct({ ...newProduct, description: e.target.value })} style={{ padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1' }} required />
              <input type="number" placeholder="Precio" value={newProduct.price} onChange={e => setNewProduct({ ...newProduct, price: +e.target.value })} style={{ padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1' }} required />
              <input type="number" placeholder="Stock" value={newProduct.stock} onChange={e => setNewProduct({ ...newProduct, stock: +e.target.value })} style={{ padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1' }} required />

              <button type="submit" style={{ padding: '10px', backgroundColor: editingProductId !== null ? '#f59e0b' : '#10b981', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold' }}>
                {editingProductId !== null ? 'Actualizar Producto' : 'Guardar Producto'}
              </button>

              {editingProductId !== null && (
                <button type="button" onClick={handleCancelarEdicion} style={{ padding: '8px', backgroundColor: '#94a3b8', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' }}>
                  Cancelar Edición
                </button>
              )}
            </form>

            {editingProductId === null && (
              <button onClick={() => void ejecutar(() => handleGuardarProducto())} style={{ marginTop: '10px', width: '100%', padding: '8px', backgroundColor: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' }}>
                🎲 Generar Producto Aleatorio
              </button>
            )}
          </div>
        </div>
      )}

      {/* VISTA 3: PEDIDOS (Admin, Operator y Customer) */}
      {account && activeTab === 'orders' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 350px', gap: '20px' }}>
          <div style={{ backgroundColor: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0', overflowX: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px', flexWrap: 'wrap', gap: '10px' }}>
              <h2 style={{ margin: 0 }}>Listado de Pedidos {isCustomer ? '(Mis Pedidos)' : ''}</h2>
              <input
                type="text"
                placeholder="🔍 Buscar pedido o factura..."
                value={searchOrderTerm}
                onChange={e => setSearchOrderTerm(e.target.value)}
                style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', width: '220px' }}
              />
            </div>

            {/* Botones / Pills de Filtro Rápido de Estado */}
            <div style={{ display: 'flex', gap: '8px', marginBottom: '15px' }}>
              {(['TODOS', 'PENDIENTES', 'ENTREGADO', 'CANCELADO'] as const).map(f => (
                <button
                  key={f}
                  onClick={() => setStatusFilter(f)}
                  style={{
                    padding: '5px 12px',
                    borderRadius: '20px',
                    border: '1px solid #cbd5e1',
                    fontSize: '12px',
                    fontWeight: 'bold',
                    cursor: 'pointer',
                    backgroundColor: statusFilter === f ? '#1e293b' : '#f8fafc',
                    color: statusFilter === f ? '#ffffff' : '#475569',
                  }}
                >
                  {f === 'TODOS' ? 'Todos' : f === 'PENDIENTES' ? '⏳ Pendientes' : f === 'ENTREGADO' ? '✅ Entregados' : '❌ Cancelados'}
                </button>
              ))}
            </div>

            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #e2e8f0', color: '#64748b', fontSize: '13px' }}>
                  <th style={{ padding: '10px' }}>ID</th>
                  <th style={{ padding: '10px' }}>Fecha / Hora</th>
                  <th style={{ padding: '10px' }}>Cliente</th>
                  <th style={{ padding: '10px' }}>Ítems / Detalle</th>
                  <th style={{ padding: '10px' }}>Total</th>
                  <th style={{ padding: '10px' }}>Estado Actual</th>
                  <th style={{ padding: '10px' }}>Facturación</th>
                  {(isAdmin || isOperator) && <th style={{ padding: '10px' }}>Cambiar Estado</th>}
                </tr>
              </thead>
              <tbody>
                {ordersFiltradas.map(o => (
                  <tr key={o.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '10px', fontWeight: 'bold' }}>#{o.id}</td>

                    <td style={{ padding: '10px', fontSize: '12px', color: '#64748b', whiteSpace: 'nowrap' }}>
                      {formatearFechaHora((o as any).createdAt || (o as any).date)}
                    </td>

                    <td style={{ padding: '10px', fontSize: '13px' }}>{o.customerEmail}</td>
                    <td style={{ padding: '10px', fontSize: '13px', color: '#334155', fontWeight: '500' }}>
                      {o.itemDescription || 'Sin detalle'}
                    </td>
                    <td style={{ padding: '10px', fontWeight: 'bold', color: '#059669', whiteSpace: 'nowrap' }}>
                      ${o.totalAmount.toLocaleString('es-CL')}
                    </td>
                    <td style={{ padding: '10px' }}>
                      <span style={{ padding: '4px 10px', borderRadius: '12px', color: '#fff', backgroundColor: getStatusColor(o.status), fontSize: '11px', fontWeight: 'bold', whiteSpace: 'nowrap' }}>
                        {o.status}
                      </span>
                    </td>

                    {/* Columna Facturación */}
                    <td style={{ padding: '10px', whiteSpace: 'nowrap' }}>
                      {o.invoiced ? (
                        <span style={{ padding: '4px 8px', borderRadius: '6px', backgroundColor: '#dcfce7', color: '#166534', fontSize: '11px', fontWeight: 'bold' }}>
                          🧾 {o.invoiceNumber}
                        </span>
                      ) : (
                        (isAdmin || isOperator) && o.status !== 'CANCELADO' ? (
                          <button
                            onClick={() => void ejecutar(() => handleFacturarPedido(o.id!))}
                            style={{ padding: '4px 10px', backgroundColor: '#0284c7', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '11px', fontWeight: 'bold' }}
                          >
                            🧾 Facturar
                          </button>
                        ) : (
                          <span style={{ fontSize: '11px', color: '#94a3b8' }}>Pendiente</span>
                        )
                      )}
                    </td>

                    {/* Selector interactivo para cambiar el estado del pedido */}
                    {(isAdmin || isOperator) && (
                      <td style={{ padding: '10px' }}>
                        <select
                          value={o.status}
                          onChange={e => void handleCambiarEstado(o.id!, e.target.value as Order['status'])}
                          style={{
                            padding: '4px 8px',
                            borderRadius: '6px',
                            border: '1px solid #cbd5e1',
                            fontSize: '12px',
                            fontWeight: 'bold',
                            backgroundColor: '#f8fafc',
                            cursor: 'pointer',
                          }}
                        >
                          <option value="CREADO">CREADO</option>
                          <option value="ACEPTADO">ACEPTADO</option>
                          <option value="EN_PREPARACIÓN">EN_PREPARACIÓN</option>
                          <option value="DESPACHADO">DESPACHADO</option>
                          <option value="ENTREGADO">ENTREGADO</option>
                          <option value="CANCELADO">CANCELADO</option>
                        </select>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Formulario lateral para Crear Pedido con Carrito y Selector de Cliente */}
          {(isCustomer || isOperator || isAdmin) && (
            <div style={{ backgroundColor: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0', height: 'fit-content' }}>
              <h3 style={{ marginTop: 0 }}>🛒 Nuevo Pedido (Carrito)</h3>
              <form onSubmit={e => void ejecutar(() => handleCrearPedido(e))} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <label style={{ fontSize: '12px', color: '#64748b', fontWeight: 'bold' }}>Cliente:</label>
                {(isOperator || isAdmin) ? (
                  <>
                    <select
                      value={selectedCustomerEmail}
                      onChange={e => setSelectedCustomerEmail(e.target.value)}
                      style={{ padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                    >
                      <option value="">-- Seleccionar cliente registrado --</option>
                      {clientesDisponibles.map(c => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                    <input
                      type="email"
                      placeholder="O ingresa correo del cliente..."
                      value={selectedCustomerEmail}
                      onChange={e => setSelectedCustomerEmail(e.target.value)}
                      style={{ padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                    />
                  </>
                ) : (
                  <input value={account.username} disabled style={{ padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#f1f5f9' }} />
                )}

                <label style={{ fontSize: '12px', color: '#64748b', fontWeight: 'bold' }}>Agregar Producto al Carrito:</label>
                <select
                  value={selectedProductId}
                  onChange={e => {
                    setSelectedProductId(e.target.value ? Number(e.target.value) : '');
                    setQuantity(1);
                  }}
                  style={{ padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                >
                  <option value="">-- Elige un producto --</option>
                  {data.products.map(p => (
                    <option key={p.id} value={p.id} disabled={p.stock <= 0}>
                      {p.name} (${p.price.toLocaleString('es-CL')}) - Stock: {p.stock}
                    </option>
                  ))}
                </select>

                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <input
                    type="number"
                    min="1"
                    max={productoSeleccionado ? productoSeleccionado.stock : 100}
                    value={quantity}
                    onChange={e => {
                      const val = +e.target.value;
                      const maxStock = productoSeleccionado ? productoSeleccionado.stock : 100;
                      setQuantity(Math.min(maxStock, Math.max(1, val)));
                    }}
                    style={{ width: '75px', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                  />
                  <button
                    type="button"
                    onClick={handleAgregarAlCarrito}
                    style={{ flex: 1, padding: '8px 10px', backgroundColor: '#0f172a', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold', fontSize: '12px' }}
                  >
                    + Agregar al Carrito
                  </button>
                </div>

                {/* Vista previa del carrito */}
                {cart.length > 0 && (
                  <div style={{ backgroundColor: '#f8fafc', padding: '12px', borderRadius: '8px', border: '1px solid #e2e8f0', marginTop: '4px' }}>
                    <div style={{ fontSize: '12px', fontWeight: 'bold', marginBottom: '6px', color: '#334155' }}>
                      Detalle del Carrito ({cart.length} {cart.length === 1 ? 'ítem' : 'ítems'}):
                    </div>
                    {cart.map(item => (
                      <div key={item.productId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', padding: '4px 0', borderBottom: '1px solid #e2e8f0' }}>
                        <span style={{ maxWidth: '170px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {item.productName} <strong>x{item.quantity}</strong>
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span>${(item.unitPrice * item.quantity).toLocaleString('es-CL')}</span>
                          <button
                            type="button"
                            onClick={() => handleQuitarDelCarrito(item.productId)}
                            title="Quitar ítem"
                            style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontWeight: 'bold', padding: '0 4px' }}
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    ))}
                    <div style={{ marginTop: '8px', textAlign: 'right', fontSize: '14px', fontWeight: 'bold', color: '#059669' }}>
                      Total Pedido: ${totalCarrito.toLocaleString('es-CL')}
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={cart.length === 0}
                  style={{
                    padding: '10px',
                    backgroundColor: cart.length === 0 ? '#94a3b8' : '#2563eb',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '6px',
                    cursor: cart.length === 0 ? 'not-allowed' : 'pointer',
                    fontWeight: 'bold',
                    marginTop: '4px',
                  }}
                >
                  Confirmar y Generar Pedido
                </button>
              </form>
            </div>
          )}
        </div>
      )}
    </main>
  );
}