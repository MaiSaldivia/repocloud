import { useState, useEffect } from 'react';
import { useMsal } from '@azure/msal-react';
import { InteractionStatus } from '@azure/msal-browser';
import { tokenRequest } from './authConfig';
import { obtenerToken } from './token';

import {
  consultarDashboard,
  crearProductoApi,
  actualizarProductoApi,
  eliminarProductoApi,
  crearPedidoApi,
  actualizarEstadoPedidoApi,
  facturarPedidoApi,
  consultarKpisApi,
  consultarTopProductosApi,
  consultarAuditoriaApi,
  consultarTimelinePedidoApi,
  consultarKafkaClusterApi,
  consultarKafkaTopicsApi,
  crearKafkaTopicApi,
  actualizarConfigKafkaTopicApi,
  eliminarKafkaTopicApi,
  consultarKafkaConsumerGroupsApi,
  eliminarKafkaConsumerGroupApi,
  consultarRabbitQueuesApi,
} from './api';

import type {
  Product,
  Order,
  OrderItem,
  DashboardData,
  AuditLogEntry,
  ReportKpisResponse,
  ProductSalesMetric,
  KafkaTopicInfo,
  KafkaConsumerGroupInfo,
  KafkaClusterInfo,
} from './api';

type ActiveTab = 'dashboard' | 'products' | 'orders' | 'reports' | 'audit' | 'kafkaAdmin';

export default function App() {
  const { instance, accounts, inProgress } = useMsal();
  const account = accounts[0];

  const rawRoles = (account?.idTokenClaims?.roles as string[]) || [];
  const email = account?.username.toLowerCase() || '';
  const isEmailAdmin = email.includes('mai.saldivia');
  const isEmailOperator = email.includes('waco') || email.includes('wacoldo');

  const isAdmin = rawRoles.includes('Admin') || isEmailAdmin;
  const isOperator = rawRoles.includes('Operator') || isEmailOperator;
  const isCustomer = rawRoles.includes('Customer') || (!isAdmin && !isOperator);

  const userRoleDisplay = isAdmin ? 'Admin' : isOperator ? 'Operator' : 'Customer';

  const defaultTab: ActiveTab = isAdmin ? 'dashboard' : (isOperator ? 'products' : 'orders');
  const [activeTab, setActiveTab] = useState<ActiveTab>(defaultTab);

  const [data, setData] = useState<DashboardData>({ products: [], orders: [] });
  const [salida, setSalida] = useState('');
  const [ocupado, setOcupado] = useState(false);

  // Búsquedas y filtros
  const [searchOrderTerm, setSearchOrderTerm] = useState('');
  const [searchProductTerm, setSearchProductTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'TODOS' | 'PENDIENTES' | 'ENTREGADO' | 'CANCELADO'>('TODOS');
  const [selectedInvoiceOrder, setSelectedInvoiceOrder] = useState<Order | null>(null);

  const bloqueado = ocupado || inProgress !== InteractionStatus.None;

  // Productos
  const [newProduct, setNewProduct] = useState({ name: '', description: '', price: 2500, stock: 20 });
  const [editingProductId, setEditingProductId] = useState<number | null>(null);

  // Pedidos y Carrito
  const [selectedProductId, setSelectedProductId] = useState<number | ''>('');
  const [quantity, setQuantity] = useState(1);
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [selectedCustomerEmail, setSelectedCustomerEmail] = useState<string>('');

  // ================= ESTADOS NUEVOS ADMIN (KAFKA / REPORT / AUDIT) =================
  // 1. Reportería KPIs
  const [reportRange, setReportRange] = useState<'all' | 'last24h' | 'last7d'>('all');
  const [kpisData, setKpisData] = useState<ReportKpisResponse | null>(null);
  const [topProducts, setTopProducts] = useState<ProductSalesMetric[]>([]);

  // 2. Auditoría Timeline
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditFilterActor, setAuditFilterActor] = useState('');
  const [auditFilterAction, setAuditFilterAction] = useState('');
  const [auditFilterOrderId, setAuditFilterOrderId] = useState('');
  const [timelineOrderId, setTimelineOrderId] = useState<string | null>(null);
  const [orderTimeline, setOrderTimeline] = useState<AuditLogEntry[]>([]);

  // 3. Kafka & MQ Admin
  const [kafkaCluster, setKafkaCluster] = useState<KafkaClusterInfo | null>(null);
  const [kafkaTopics, setKafkaTopics] = useState<KafkaTopicInfo[]>([]);
  const [kafkaGroups, setKafkaGroups] = useState<KafkaConsumerGroupInfo[]>([]);
  const [rabbitQueues, setRabbitQueues] = useState<any[]>([]);
  const [newTopic, setNewTopic] = useState({
    name: '',
    partitions: 3,
    replicationFactor: 3,
    cleanupPolicy: 'delete',
    retentionMs: '432000000',
  });
  const [editingTopic, setEditingTopic] = useState<KafkaTopicInfo | null>(null);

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
    if (!account) return;
    const res = await consultarDashboard(instance, account);
    setData(res);
    setSalida(`Datos actualizados desde el BFF. Conectado como ${userRoleDisplay}.`);
  }

  async function cargarReporteria(range: 'all' | 'last24h' | 'last7d' = reportRange) {
    if (!account || !isAdmin) return;
    const [kpis, tops] = await Promise.all([
      consultarKpisApi(instance, account, range),
      consultarTopProductosApi(instance, account),
    ]);
    setKpisData(kpis);
    setTopProducts(tops);
  }

  async function cargarAuditoria() {
    if (!account || !isAdmin) return;
    const logs = await consultarAuditoriaApi(instance, account, {
      actor: auditFilterActor.trim() || undefined,
      action: auditFilterAction.trim() || undefined,
      entityId: auditFilterOrderId.trim() || undefined,
    });
    setAuditLogs(logs);
  }

  async function verTimelinePedido(orderId: string) {
    if (!account || !isAdmin) return;
    setTimelineOrderId(orderId);
    const events = await consultarTimelinePedidoApi(instance, account, orderId);
    setOrderTimeline(events);
  }

  async function cargarKafkaAdmin() {
    if (!account || !isAdmin) return;
    const [cluster, topics, groups] = await Promise.all([
      consultarKafkaClusterApi(instance, account),
      consultarKafkaTopicsApi(instance, account),
      consultarKafkaConsumerGroupsApi(instance, account),
    ]);
    setKafkaCluster(cluster);
    setKafkaTopics(topics);
    setKafkaGroups(groups);
    try {
      const queues = await consultarRabbitQueuesApi(instance, account);
      setRabbitQueues(Array.isArray(queues) ? queues : []);
    } catch {
      setRabbitQueues([]);
    }
  }

  useEffect(() => {
    if (account) {
      void cargarDatos();
      setActiveTab(isAdmin ? 'dashboard' : (isOperator ? 'products' : 'orders'));
    }
  }, [account, isAdmin, isOperator]);

  useEffect(() => {
    if (!account || !isAdmin) return;
    if (activeTab === 'reports') void cargarReporteria(reportRange);
    if (activeTab === 'audit') void cargarAuditoria();
    if (activeTab === 'kafkaAdmin') void cargarKafkaAdmin();
  }, [activeTab]);

  // CRUD Productos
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

  // Carrito y Pedidos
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
    setSalida(`✅ Pedido creado para ${clienteFinal} y publicado en Kafka (orders.events + audit.timeline).`);
  }

  async function handleCambiarEstado(id: number, status: Order['status']) {
    if (account) {
      try {
        await actualizarEstadoPedidoApi(instance, account, id, status);
        await cargarDatos();
        setSalida(`✅ Pedido #${id} -> ${status}. Evento transmitido a RabbitMQ + Apache Kafka.`);
      } catch (err: any) {
        setSalida('⚠️ Regla de Negocio Rechazada: ' + err.message);
      }
    }
  }

  async function handleFacturarPedido(id: number) {
    if (!account) return;
    await facturarPedidoApi(instance, account, id);
    await cargarDatos();
    setSalida(`🧾 Factura emitida para pedido #${id} y registrada en RabbitMQ + Apache Kafka.`);
  }

  // Acciones Admin Kafka
  async function handleCrearTopicKafka(e: React.FormEvent) {
    e.preventDefault();
    if (!account || !newTopic.name.trim()) return;
    await crearKafkaTopicApi(instance, account, {
      ...newTopic,
      name: newTopic.name.trim(),
    });
    setNewTopic({ name: '', partitions: 3, replicationFactor: 3, cleanupPolicy: 'delete', retentionMs: '432000000' });
    await cargarKafkaAdmin();
    setSalida(`✅ Tópico Kafka '${newTopic.name}' creado en el clúster.`);
  }

  async function handleGuardarConfigTopic(e: React.FormEvent) {
    e.preventDefault();
    if (!account || !editingTopic) return;
    await actualizarConfigKafkaTopicApi(instance, account, editingTopic.name, {
      cleanupPolicy: editingTopic.cleanupPolicy,
      retentionMs: editingTopic.retentionMs,
    });
    setSalida(`✅ Configuración actualizada para el tópico '${editingTopic.name}'.`);
    setEditingTopic(null);
    await cargarKafkaAdmin();
  }

  async function handleEliminarTopic(name: string) {
    if (!account) return;
    if (!confirm(`¿Eliminar el tópico Kafka '${name}'?`)) return;
    await eliminarKafkaTopicApi(instance, account, name);
    await cargarKafkaAdmin();
    setSalida(`🗑️ Tópico '${name}' eliminado.`);
  }

  async function handleEliminarConsumerGroup(groupId: string) {
    if (!account) return;
    if (!confirm(`¿Eliminar el Consumer Group '${groupId}'? (Debe estar vacío/inactivo)`)) return;
    await eliminarKafkaConsumerGroupApi(instance, account, groupId);
    await cargarKafkaAdmin();
    setSalida(`🗑️ Consumer Group '${groupId}' eliminado.`);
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
      case 'EN_PREPARACION':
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

  const formatearFechaHora = (fechaString?: string) => {
    if (!fechaString) return 'Sin registro';
    const utcString = (fechaString.endsWith('Z') || fechaString.includes('+'))
      ? fechaString
      : `${fechaString}Z`;
    const d = new Date(utcString);
    if (isNaN(d.getTime())) return fechaString;
    return d.toLocaleString('es-CL', {
      timeZone: 'America/Santiago',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }) + ' hrs';
  };

  const productosFiltrados = data.products.filter(p =>
    p.name.toLowerCase().includes(searchProductTerm.toLowerCase()) ||
    p.description.toLowerCase().includes(searchProductTerm.toLowerCase())
  );

  const userOrders = isCustomer
    ? data.orders.filter(o => o.customerEmail.toLowerCase() === account?.username.toLowerCase())
    : data.orders;

  const ordersFiltradas = userOrders
    .filter(o => {
      const matchesSearch =
        o.customerEmail.toLowerCase().includes(searchOrderTerm.toLowerCase()) ||
        o.status.toLowerCase().includes(searchOrderTerm.toLowerCase()) ||
        (o.itemDescription && o.itemDescription.toLowerCase().includes(searchOrderTerm.toLowerCase())) ||
        (o.invoiceNumber && o.invoiceNumber.toLowerCase().includes(searchOrderTerm.toLowerCase()));

      if (!matchesSearch) return false;
      if (statusFilter === 'PENDIENTES') {
        return ['CREADO', 'ACEPTADO', 'EN_PREPARACION', 'EN_PREPARACIÓN', 'DESPACHADO'].includes(o.status);
      }
      if (statusFilter === 'ENTREGADO') return o.status === 'ENTREGADO';
      if (statusFilter === 'CANCELADO') return o.status === 'CANCELADO';
      return true;
    })
    .sort((a, b) => (b.id || 0) - (a.id || 0));

  const productoSeleccionado = data.products.find(p => p.id === Number(selectedProductId));
  const totalCarrito = cart.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0);

  return (
    <main style={{ maxWidth: 1260, margin: '20px auto', padding: 20, fontFamily: 'system-ui, -apple-system, sans-serif' }}>
      {/* Header */}
      <header style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '20px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)', marginBottom: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '24px', color: '#1e293b' }}>🥖 Pedidos360 - Red de Panaderías & Cafés</h1>
            <p style={{ margin: '4px 0 0 0', color: '#64748b', fontSize: '14px' }}>
              Arquitectura Event-Driven Cloud-Native (Apache Kafka + RabbitMQ + Entra ID)
            </p>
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
                2. Actualizar Dashboard BFF
              </button>
              <button disabled={bloqueado} onClick={() => void ejecutar(salir)} style={{ padding: '6px 12px', backgroundColor: '#ef4444', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '13px', marginLeft: 'auto' }}>
                Cerrar sesión
              </button>
            </>
          )}
        </div>

        {/* Tabs Navegación Restringidas por Rol */}
        {account && (
          <div style={{ display: 'flex', gap: '8px', marginTop: '20px', borderTop: '1px solid #f1f5f9', paddingTop: '15px', flexWrap: 'wrap' }}>
            {isAdmin && (
              <button onClick={() => setActiveTab('dashboard')} style={{ padding: '8px 14px', borderRadius: '6px', border: 'none', backgroundColor: activeTab === 'dashboard' ? '#1e293b' : '#f1f5f9', color: activeTab === 'dashboard' ? '#fff' : '#475569', cursor: 'pointer', fontWeight: 'bold', fontSize: '13px' }}>
                📊 Resumen General
              </button>
            )}

            {(isAdmin || isOperator) && (
              <button onClick={() => setActiveTab('products')} style={{ padding: '8px 14px', borderRadius: '6px', border: 'none', backgroundColor: activeTab === 'products' ? '#1e293b' : '#f1f5f9', color: activeTab === 'products' ? '#fff' : '#475569', cursor: 'pointer', fontWeight: 'bold', fontSize: '13px' }}>
                🥐 Catálogo ({data.products.length})
              </button>
            )}

            <button onClick={() => setActiveTab('orders')} style={{ padding: '8px 14px', borderRadius: '6px', border: 'none', backgroundColor: activeTab === 'orders' ? '#1e293b' : '#f1f5f9', color: activeTab === 'orders' ? '#fff' : '#475569', cursor: 'pointer', fontWeight: 'bold', fontSize: '13px' }}>
              📦 Pedidos ({ordersFiltradas.length})
            </button>

            {isAdmin && (
              <>
                <button onClick={() => setActiveTab('reports')} style={{ padding: '8px 14px', borderRadius: '6px', border: 'none', backgroundColor: activeTab === 'reports' ? '#7c3aed' : '#f3e8ff', color: activeTab === 'reports' ? '#fff' : '#6b21a8', cursor: 'pointer', fontWeight: 'bold', fontSize: '13px' }}>
                  📈 Reportería & KPIs (Kafka)
                </button>
                <button onClick={() => setActiveTab('audit')} style={{ padding: '8px 14px', borderRadius: '6px', border: 'none', backgroundColor: activeTab === 'audit' ? '#0f766e' : '#ccfbf1', color: activeTab === 'audit' ? '#fff' : '#115e59', cursor: 'pointer', fontWeight: 'bold', fontSize: '13px' }}>
                  🔍 Auditoría Timeline
                </button>
                <button onClick={() => setActiveTab('kafkaAdmin')} style={{ padding: '8px 14px', borderRadius: '6px', border: 'none', backgroundColor: activeTab === 'kafkaAdmin' ? '#b45309' : '#fef3c7', color: activeTab === 'kafkaAdmin' ? '#fff' : '#92400e', cursor: 'pointer', fontWeight: 'bold', fontSize: '13px' }}>
                  ⚙️ Admin Kafka / MQ
                </button>
              </>
            )}
          </div>
        )}
      </header>

      {/* Salida de Log / Excepciones */}
      {salida && (
        <div style={{ backgroundColor: '#1e293b', color: '#38bdf8', padding: '12px 16px', borderRadius: '8px', marginBottom: '20px', fontSize: '13px', fontFamily: 'monospace', whiteSpace: 'pre-wrap' }}>
          {salida}
        </div>
      )}

      {/* VISTA 1: RESUMEN GENERAL (Solo Admin) */}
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
                    <td style={{ padding: '10px', whiteSpace: 'nowrap' }}>
                      {o.invoiced ? (
                        <button
                          type="button"
                          onClick={() => setSelectedInvoiceOrder(o)}
                          style={{ padding: '4px 8px', borderRadius: '6px', backgroundColor: '#dcfce7', color: '#166534', border: '1px solid #86efac', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer' }}
                        >
                          🧾 {o.invoiceNumber}
                        </button>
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
                          <option value="EN_PREPARACION">EN_PREPARACION</option>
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

          {/* Carrito lateral */}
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

      {/* ========================================================================= */}
      {/* VISTA 4: REPORTERÍA & KPIs EN TIEMPO REAL (ms-pedidos360-report - Admin)  */}
      {/* ========================================================================= */}
      {account && activeTab === 'reports' && isAdmin && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ backgroundColor: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h2 style={{ margin: 0, color: '#1e293b' }}>📈 Analítica y KPIs en Tiempo Real (Tópico Kafka: orders.events)</h2>
              <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748b' }}>
                Proyección calculada por <code>ms-pedidos360-report</code> (Consumer Group: <code>cg-report</code>)
              </p>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              {(['all', 'last24h', 'last7d'] as const).map(r => (
                <button
                  key={r}
                  onClick={() => {
                    setReportRange(r);
                    void ejecutar(() => cargarReporteria(r));
                  }}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: reportRange === r ? '#7c3aed' : '#f8fafc',
                    color: reportRange === r ? '#fff' : '#334155',
                    fontWeight: 'bold',
                    fontSize: '12px',
                    cursor: 'pointer',
                  }}
                >
                  {r === 'all' ? 'Todo el historial' : r === 'last24h' ? 'Últimas 24h' : 'Últimos 7 días'}
                </button>
              ))}
              <button
                onClick={() => void ejecutar(() => cargarReporteria(reportRange))}
                style={{ padding: '6px 14px', borderRadius: '6px', border: 'none', backgroundColor: '#1e293b', color: '#fff', fontWeight: 'bold', fontSize: '12px', cursor: 'pointer' }}
              >
                🔄 Refrescar
              </button>
            </div>
          </div>

          {kpisData && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
                <div style={{ backgroundColor: '#fff', padding: '18px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 'bold' }}>VENTAS ACUMULADAS</div>
                  <div style={{ fontSize: '28px', fontWeight: 'bold', color: '#059669', marginTop: '6px' }}>
                    ${(kpisData.totalSales || 0).toLocaleString('es-CL')}
                  </div>
                </div>
                <div style={{ backgroundColor: '#fff', padding: '18px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 'bold' }}>LEAD TIME PROMEDIO</div>
                  <div style={{ fontSize: '28px', fontWeight: 'bold', color: '#7c3aed', marginTop: '6px' }}>
                    {kpisData.averageLeadTimeMinutes ?? 0} min
                  </div>
                  <div style={{ fontSize: '11px', color: '#94a3b8' }}>Desde CREADO hasta ENTREGADO</div>
                </div>
                <div style={{ backgroundColor: '#fff', padding: '18px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 'bold' }}>PEDIDOS ACTIVOS</div>
                  <div style={{ fontSize: '28px', fontWeight: 'bold', color: '#2563eb', marginTop: '6px' }}>
                    {kpisData.activeOrders ?? 0}
                  </div>
                  <div style={{ fontSize: '11px', color: '#94a3b8' }}>En curso (Creado a Despachado)</div>
                </div>
                <div style={{ backgroundColor: '#fff', padding: '18px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 'bold' }}>ENTREGADOS / CANCELADOS</div>
                  <div style={{ fontSize: '28px', fontWeight: 'bold', color: '#1e293b', marginTop: '6px' }}>
                    {kpisData.deliveredOrders ?? 0} / <span style={{ color: '#ef4444' }}>{kpisData.cancelledOrders ?? 0}</span>
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                {/* Ventas por Hora */}
                <div style={{ backgroundColor: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                  <h3 style={{ marginTop: 0, fontSize: '16px' }}>🕒 Ventas por Franja Horaria</h3>
                  {kpisData.salesByHour && kpisData.salesByHour.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {kpisData.salesByHour.map((item, idx) => {
                        const maxVal = Math.max(...kpisData.salesByHour.map(s => s.total), 1);
                        const pct = Math.max(8, Math.round((item.total / maxVal) * 100));
                        return (
                          <div key={idx}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '4px' }}>
                              <strong>{item.hour}</strong>
                              <span style={{ color: '#059669', fontWeight: 'bold' }}>${item.total.toLocaleString('es-CL')}</span>
                            </div>
                            <div style={{ width: '100%', backgroundColor: '#f1f5f9', borderRadius: '6px', height: '10px' }}>
                              <div style={{ width: `${pct}%`, backgroundColor: '#7c3aed', height: '10px', borderRadius: '6px' }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p style={{ color: '#64748b', fontSize: '13px' }}>Aún no hay eventos de ventas registrados en Kafka.</p>
                  )}
                </div>

                {/* Top Productos */}
                <div style={{ backgroundColor: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                  <h3 style={{ marginTop: 0, fontSize: '16px' }}>🏆 Top Productos Más Vendidos</h3>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                    <thead>
                      <tr style={{ borderBottom: '2px solid #e2e8f0', color: '#64748b' }}>
                        <th style={{ padding: '8px' }}>Producto</th>
                        <th style={{ padding: '8px' }}>Unidades</th>
                        <th style={{ padding: '8px' }}>Ingresos</th>
                      </tr>
                    </thead>
                    <tbody>
                      {topProducts.map((tp, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '8px', fontWeight: '600' }}>{tp.productName}</td>
                          <td style={{ padding: '8px' }}>{tp.totalUnitsSold} un.</td>
                          <td style={{ padding: '8px', color: '#059669', fontWeight: 'bold' }}>${(tp.totalRevenue || 0).toLocaleString('es-CL')}</td>
                        </tr>
                      ))}
                      {topProducts.length === 0 && (
                        <tr>
                          <td colSpan={3} style={{ padding: '12px', color: '#64748b' }}>Sin datos de productos aún.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* VISTA 5: AUDITORÍA & TIMELINE DE EVENTOS (ms-pedidos360-audit - Admin)    */}
      {/* ========================================================================= */}
      {account && activeTab === 'audit' && isAdmin && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ backgroundColor: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '15px' }}>
              <div>
                <h2 style={{ margin: 0, color: '#1e293b' }}>🔍 Bitácora de Auditoría Inmutable (Tópico Kafka: audit.timeline)</h2>
                <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748b' }}>
                  Trazabilidad completa (quién / qué / cuándo / desde dónde) consumida por <code>ms-pedidos360-audit</code> (<code>cg-audit</code>)
                </p>
              </div>
              <button
                onClick={() => void ejecutar(cargarAuditoria)}
                style={{ padding: '8px 14px', borderRadius: '6px', border: 'none', backgroundColor: '#0f766e', color: '#fff', fontWeight: 'bold', fontSize: '12px', cursor: 'pointer' }}
              >
                🔄 Buscar / Actualizar Bitácora
              </button>
            </div>

            {/* Filtros de búsqueda */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px', marginBottom: '15px' }}>
              <input
                placeholder="Filtrar por Actor (email)..."
                value={auditFilterActor}
                onChange={e => setAuditFilterActor(e.target.value)}
                style={{ padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px' }}
              />
              <select
                value={auditFilterAction}
                onChange={e => setAuditFilterAction(e.target.value)}
                style={{ padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px' }}
              >
                <option value="">-- Todas las Acciones --</option>
                <option value="OrderCreated">OrderCreated</option>
                <option value="OrderAccepted">OrderAccepted</option>
                <option value="OrderPreparing">OrderPreparing</option>
                <option value="OrderDispatched">OrderDispatched</option>
                <option value="OrderDelivered">OrderDelivered</option>
                <option value="OrderCancelled">OrderCancelled</option>
                <option value="OrderInvoiced">OrderInvoiced</option>
              </select>
              <input
                placeholder="ID Pedido (ej: 12)..."
                value={auditFilterOrderId}
                onChange={e => setAuditFilterOrderId(e.target.value)}
                style={{ padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px' }}
              />
            </div>

            {/* Timeline específico si seleccionó un pedido */}
            {timelineOrderId && (
              <div style={{ backgroundColor: '#f0fdfa', border: '1px solid #5eead4', borderRadius: '10px', padding: '16px', marginBottom: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                  <strong style={{ color: '#115e59' }}>🕒 Línea de Tiempo Cronológica — Pedido #{timelineOrderId}</strong>
                  <button
                    onClick={() => setTimelineOrderId(null)}
                    style={{ background: 'none', border: 'none', color: '#0f766e', cursor: 'pointer', fontWeight: 'bold' }}
                  >
                    ✕ Cerrar Timeline
                  </button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {orderTimeline.map((ev, i) => (
                    <div key={i} style={{ display: 'flex', gap: '12px', alignItems: 'center', backgroundColor: '#fff', padding: '8px 12px', borderRadius: '6px', border: '1px solid #ccfbf1', fontSize: '12px' }}>
                      <span style={{ fontWeight: 'bold', color: '#0f766e', minWidth: '150px' }}>{formatearFechaHora(ev.timestamp)}</span>
                      <span style={{ padding: '2px 8px', borderRadius: '10px', backgroundColor: '#115e59', color: '#fff', fontWeight: 'bold' }}>{ev.action}</span>
                      <span><strong>Actor:</strong> {ev.actor}</span>
                      <span style={{ color: '#475569' }}>{ev.details}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid #e2e8f0', color: '#64748b' }}>
                    <th style={{ padding: '10px' }}>Cuándo</th>
                    <th style={{ padding: '10px' }}>Pedido</th>
                    <th style={{ padding: '10px' }}>Acción (Qué)</th>
                    <th style={{ padding: '10px' }}>Actor (Quién)</th>
                    <th style={{ padding: '10px' }}>Origen (Desde dónde)</th>
                    <th style={{ padding: '10px' }}>Detalle</th>
                    <th style={{ padding: '10px' }}>Timeline</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.map(log => (
                    <tr key={log.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '10px', whiteSpace: 'nowrap', fontSize: '12px', color: '#64748b' }}>{formatearFechaHora(log.timestamp)}</td>
                      <td style={{ padding: '10px', fontWeight: 'bold' }}>#{log.entityId}</td>
                      <td style={{ padding: '10px' }}>
                        <span style={{ padding: '3px 8px', borderRadius: '10px', backgroundColor: '#e0f2fe', color: '#0369a1', fontWeight: 'bold', fontSize: '11px' }}>
                          {log.action}
                        </span>
                      </td>
                      <td style={{ padding: '10px' }}>{log.actor}</td>
                      <td style={{ padding: '10px', fontSize: '12px', color: '#64748b' }}>{log.source}</td>
                      <td style={{ padding: '10px', color: '#334155' }}>{log.details}</td>
                      <td style={{ padding: '10px' }}>
                        <button
                          onClick={() => void ejecutar(() => verTimelinePedido(log.entityId))}
                          style={{ padding: '4px 8px', backgroundColor: '#0f766e', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '11px', fontWeight: 'bold' }}
                        >
                          Ver Ciclo
                        </button>
                      </td>
                    </tr>
                  ))}
                  {auditLogs.length === 0 && (
                    <tr>
                      <td colSpan={7} style={{ padding: '16px', textAlign: 'center', color: '#64748b' }}>
                        No hay registros de auditoría para los filtros seleccionados.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* VISTA 6: ADMINISTRACIÓN KAFKA & RABBITMQ (ms-pedidos360-kafka-admin)      */}
      {/* ========================================================================= */}
      {account && activeTab === 'kafkaAdmin' && isAdmin && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Estado del Clúster Kafka */}
          <div style={{ backgroundColor: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div>
                <h2 style={{ margin: 0, color: '#1e293b' }}>⚙️ Administración Clúster Apache Kafka & Mensajería Híbrida</h2>
                <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748b' }}>
                  Operaciones en vivo vía <code>AdminClient</code> (<code>ms-pedidos360-kafka-admin</code>)
                </p>
              </div>
              <button
                onClick={() => void ejecutar(cargarKafkaAdmin)}
                style={{ padding: '8px 14px', borderRadius: '6px', border: 'none', backgroundColor: '#b45309', color: '#fff', fontWeight: 'bold', fontSize: '12px', cursor: 'pointer' }}
              >
                🔄 Refrescar Clúster
              </button>
            </div>

            {kafkaCluster && (
              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginTop: '10px' }}>
                <div style={{ padding: '10px 14px', backgroundColor: '#fef3c7', borderRadius: '8px', fontSize: '13px' }}>
                  <strong>Cluster ID:</strong> <code>{kafkaCluster.clusterId}</code>
                </div>
                <div style={{ padding: '10px 14px', backgroundColor: '#dcfce7', borderRadius: '8px', fontSize: '13px', color: '#166534' }}>
                  <strong>Brokers Online:</strong> {kafkaCluster.brokersCount} nodos (Controller: Broker #{kafkaCluster.controllerId})
                </div>
                {kafkaCluster.brokers.map(b => (
                  <div key={b.id} style={{ padding: '10px 14px', backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '12px' }}>
                    🖥️ <strong>Broker {b.id}</strong> ({b.host}:{b.port}) {b.isController ? '⭐' : ''}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Tópicos Kafka + Formulario Crear/Editar */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 330px', gap: '20px' }}>
            <div style={{ backgroundColor: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0', overflowX: 'auto' }}>
              <h3 style={{ marginTop: 0 }}>📚 Tópicos del Clúster Kafka ({kafkaTopics.length})</h3>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid #e2e8f0', color: '#64748b' }}>
                    <th style={{ padding: '8px' }}>Tópico</th>
                    <th style={{ padding: '8px' }}>Particiones</th>
                    <th style={{ padding: '8px' }}>Réplicas</th>
                    <th style={{ padding: '8px' }}>Cleanup Policy</th>
                    <th style={{ padding: '8px' }}>Retention (ms)</th>
                    <th style={{ padding: '8px' }}>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {kafkaTopics.map(t => (
                    <tr key={t.name} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '8px', fontWeight: 'bold', color: '#1e293b' }}>{t.name}</td>
                      <td style={{ padding: '8px' }}>{t.partitions}</td>
                      <td style={{ padding: '8px' }}>{t.replicationFactor}</td>
                      <td style={{ padding: '8px' }}><code>{t.cleanupPolicy}</code></td>
                      <td style={{ padding: '8px' }}><code>{t.retentionMs}</code></td>
                      <td style={{ padding: '8px', display: 'flex', gap: '6px' }}>
                        <button
                          onClick={() => setEditingTopic({ ...t })}
                          style={{ padding: '4px 8px', backgroundColor: '#f59e0b', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '11px', fontWeight: 'bold' }}
                        >
                          Config
                        </button>
                        <button
                          onClick={() => void ejecutar(() => handleEliminarTopic(t.name))}
                          style={{ padding: '4px 8px', backgroundColor: '#ef4444', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '11px' }}
                        >
                          Borrar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ backgroundColor: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0', height: 'fit-content' }}>
              {editingTopic ? (
                <>
                  <h3 style={{ marginTop: 0 }}>✏️ Editar Config: {editingTopic.name}</h3>
                  <form onSubmit={e => void ejecutar(() => handleGuardarConfigTopic(e))} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <label style={{ fontSize: '12px', fontWeight: 'bold' }}>Cleanup Policy:</label>
                    <select
                      value={editingTopic.cleanupPolicy}
                      onChange={e => setEditingTopic({ ...editingTopic, cleanupPolicy: e.target.value })}
                      style={{ padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                    >
                      <option value="delete">delete</option>
                      <option value="compact">compact</option>
                      <option value="compact,delete">compact,delete</option>
                    </select>
                    <label style={{ fontSize: '12px', fontWeight: 'bold' }}>Retention (ms):</label>
                    <input
                      value={editingTopic.retentionMs}
                      onChange={e => setEditingTopic({ ...editingTopic, retentionMs: e.target.value })}
                      style={{ padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                    />
                    <button type="submit" style={{ padding: '10px', backgroundColor: '#f59e0b', color: '#fff', border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer' }}>
                      Guardar Configuración
                    </button>
                    <button type="button" onClick={() => setEditingTopic(null)} style={{ padding: '8px', backgroundColor: '#94a3b8', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' }}>
                      Cancelar
                    </button>
                  </form>
                </>
              ) : (
                <>
                  <h3 style={{ marginTop: 0 }}>+ Crear Tópico Kafka</h3>
                  <form onSubmit={e => void ejecutar(() => handleCrearTopicKafka(e))} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <input
                      placeholder="Nombre tópico (ej: orders.test)"
                      value={newTopic.name}
                      onChange={e => setNewTopic({ ...newTopic, name: e.target.value })}
                      style={{ padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                      required
                    />
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <div style={{ flex: 1 }}>
                        <label style={{ fontSize: '11px', color: '#64748b' }}>Particiones:</label>
                        <input
                          type="number"
                          min="1"
                          max="12"
                          value={newTopic.partitions}
                          onChange={e => setNewTopic({ ...newTopic, partitions: +e.target.value })}
                          style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                        />
                      </div>
                      <div style={{ flex: 1 }}>
                        <label style={{ fontSize: '11px', color: '#64748b' }}>Réplicas:</label>
                        <input
                          type="number"
                          min="1"
                          max="3"
                          value={newTopic.replicationFactor}
                          onChange={e => setNewTopic({ ...newTopic, replicationFactor: +e.target.value })}
                          style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                        />
                      </div>
                    </div>
                    <select
                      value={newTopic.cleanupPolicy}
                      onChange={e => setNewTopic({ ...newTopic, cleanupPolicy: e.target.value })}
                      style={{ padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                    >
                      <option value="delete">cleanup.policy = delete</option>
                      <option value="compact">cleanup.policy = compact</option>
                      <option value="compact,delete">cleanup.policy = compact,delete</option>
                    </select>
                    <input
                      placeholder="retention.ms (ej: 432000000)"
                      value={newTopic.retentionMs}
                      onChange={e => setNewTopic({ ...newTopic, retentionMs: e.target.value })}
                      style={{ padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                    />
                    <button type="submit" style={{ padding: '10px', backgroundColor: '#10b981', color: '#fff', border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer' }}>
                      Crear Tópico
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>

          {/* Consumer Groups Kafka + Colas RabbitMQ */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
            <div style={{ backgroundColor: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
              <h3 style={{ marginTop: 0 }}>👥 Consumer Groups Activos ({kafkaGroups.length})</h3>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid #e2e8f0', color: '#64748b' }}>
                    <th style={{ padding: '8px' }}>Group ID</th>
                    <th style={{ padding: '8px' }}>Estado</th>
                    <th style={{ padding: '8px' }}>Miembros</th>
                    <th style={{ padding: '8px' }}>Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {kafkaGroups.map(g => (
                    <tr key={g.groupId} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '8px', fontWeight: 'bold' }}>{g.groupId}</td>
                      <td style={{ padding: '8px' }}>
                        <span style={{ padding: '2px 8px', borderRadius: '10px', backgroundColor: g.state === 'STABLE' ? '#dcfce7' : '#f1f5f9', color: g.state === 'STABLE' ? '#166534' : '#475569', fontSize: '11px', fontWeight: 'bold' }}>
                          {g.state}
                        </span>
                      </td>
                      <td style={{ padding: '8px' }}>{g.membersCount}</td>
                      <td style={{ padding: '8px' }}>
                        <button
                          onClick={() => void ejecutar(() => handleEliminarConsumerGroup(g.groupId))}
                          style={{ padding: '4px 8px', backgroundColor: '#ef4444', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '11px' }}
                        >
                          Eliminar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ backgroundColor: '#fff', padding: '20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
              <h3 style={{ marginTop: 0 }}>🐇 Colas de Comandos RabbitMQ ({rabbitQueues.length})</h3>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid #e2e8f0', color: '#64748b' }}>
                    <th style={{ padding: '8px' }}>Cola</th>
                    <th style={{ padding: '8px' }}>Mensajes</th>
                    <th style={{ padding: '8px' }}>Consumidores</th>
                  </tr>
                </thead>
                <tbody>
                  {rabbitQueues.map((q: any, idx: number) => (
                    <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '8px', fontWeight: 'bold' }}>{q.name}</td>
                      <td style={{ padding: '8px' }}>{q.messages ?? 0}</td>
                      <td style={{ padding: '8px' }}>{q.consumers ?? 0}</td>
                    </tr>
                  ))}
                  {rabbitQueues.length === 0 && (
                    <tr>
                      <td colSpan={3} style={{ padding: '12px', color: '#64748b' }}>Sin conexión directa o sin colas listadas.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE VISUALIZACIÓN DE FACTURA ELECTRÓNICA */}
      {selectedInvoiceOrder && (
        <div
          onClick={() => setSelectedInvoiceOrder(null)}
          style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.6)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000 }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{ backgroundColor: '#fff', padding: '28px', borderRadius: '12px', width: '100%', maxWidth: '480px', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.2)', border: '1px solid #e2e8f0' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '2px solid #1e293b', paddingBottom: '12px' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '18px', color: '#1e293b' }}>🥖 Pedidos360 SpA</h2>
                <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: '#64748b' }}>Giro: Elaboración y Venta de Panadería y Café</p>
              </div>
              <div style={{ border: '2px solid #dc2626', color: '#dc2626', padding: '6px 10px', borderRadius: '6px', textAlign: 'center', fontWeight: 'bold', fontSize: '12px' }}>
                <div>FACTURA ELECTRÓNICA</div>
                <div>N° {selectedInvoiceOrder.invoiceNumber}</div>
              </div>
            </div>

            <div style={{ marginTop: '14px', fontSize: '13px', color: '#334155', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div><strong>Pedido Asociado:</strong> #{selectedInvoiceOrder.id}</div>
              <div><strong>Cliente:</strong> {selectedInvoiceOrder.customerEmail}</div>
              <div><strong>Fecha Emisión:</strong> {formatearFechaHora(selectedInvoiceOrder.invoicedAt || selectedInvoiceOrder.createdAt)}</div>
              <div><strong>Estado Pedido:</strong> {selectedInvoiceOrder.status}</div>
            </div>

            <div style={{ marginTop: '16px', borderTop: '1px solid #e2e8f0', borderBottom: '1px solid #e2e8f0', padding: '10px 0' }}>
              <div style={{ fontSize: '12px', fontWeight: 'bold', color: '#64748b', marginBottom: '6px' }}>DETALLE DE ÍTEMS FACTURADOS</div>
              {selectedInvoiceOrder.items && selectedInvoiceOrder.items.length > 0 ? (
                selectedInvoiceOrder.items.map((item, idx) => (
                  <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', padding: '3px 0' }}>
                    <span>{item.productName} (x{item.quantity})</span>
                    <strong>${(item.unitPrice * item.quantity).toLocaleString('es-CL')}</strong>
                  </div>
                ))
              ) : (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                  <span>{selectedInvoiceOrder.itemDescription}</span>
                  <strong>${selectedInvoiceOrder.totalAmount.toLocaleString('es-CL')}</strong>
                </div>
              )}
            </div>

            <div style={{ marginTop: '12px', textAlign: 'right', fontSize: '13px', color: '#334155' }}>
              <div>Monto Neto: ${Math.round(selectedInvoiceOrder.totalAmount / 1.19).toLocaleString('es-CL')}</div>
              <div>IVA (19%): ${(selectedInvoiceOrder.totalAmount - Math.round(selectedInvoiceOrder.totalAmount / 1.19)).toLocaleString('es-CL')}</div>
              <div style={{ fontSize: '16px', fontWeight: 'bold', color: '#059669', marginTop: '4px' }}>
                Total Facturado: ${selectedInvoiceOrder.totalAmount.toLocaleString('es-CL')}
              </div>
            </div>

            <div style={{ marginTop: '18px', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button
                type="button"
                onClick={() => window.print()}
                style={{ padding: '8px 14px', backgroundColor: '#0284c7', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold' }}
              >
                🖨️ Imprimir / PDF
              </button>
              <button
                type="button"
                onClick={() => setSelectedInvoiceOrder(null)}
                style={{ padding: '8px 14px', backgroundColor: '#1e293b', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold' }}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}