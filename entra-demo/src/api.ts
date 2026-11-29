import type {
  AccountInfo,
  IPublicClientApplication,
} from '@azure/msal-browser';
import { obtenerToken } from './token';

export interface Product {
  id?: number;
  name: string;
  description: string;
  price: number;
  stock: number;
}

export interface OrderItem {
  id?: number;
  productId: number;
  productName: string;
  quantity: number;
  unitPrice: number;
}

export interface Order {
  id?: number;
  customerEmail: string;
  productId?: number;
  itemDescription?: string;
  quantity?: number;
  items?: OrderItem[];
  totalAmount: number;
  status: 'CREADO' | 'ACEPTADO' | 'EN_PREPARACION' | 'EN_PREPARACIÓN' | 'DESPACHADO' | 'ENTREGADO' | 'CANCELADO';
  invoiced?: boolean;
  invoiceNumber?: string;
  invoicedAt?: string;
  createdAt?: string;
}

export interface DashboardData {
  products: Product[];
  orders: Order[];
}

export interface AuditLogEntry {
  id: number;
  eventId: string;
  timestamp: string;
  entityType: string;
  entityId: string;
  action: string;
  actor: string;
  source: string;
  details: string;
}

export interface ReportKpisResponse {
  range: string;
  totalOrders: number;
  totalSales: number;
  activeOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  averageLeadTimeMinutes: number;
  statusBreakdown: Record<string, number>;
  salesByHour: Array<{ hour: string; total: number }>;
}

export interface ProductSalesMetric {
  productName: string;
  totalUnitsSold: number;
  totalRevenue: number;
}

export interface KafkaTopicInfo {
  name: string;
  partitions: number;
  replicationFactor: number;
  cleanupPolicy: string;
  retentionMs: string;
}

export interface KafkaConsumerGroupInfo {
  groupId: string;
  state: string;
  membersCount: number;
  coordinator: string;
}

export interface KafkaClusterInfo {
  clusterId: string;
  controllerId: number;
  brokersCount: number;
  brokers: Array<{ id: number; host: string; port: number; isController: boolean }>;
}

async function fetchConAuth(
  instance: IPublicClientApplication,
  account: AccountInfo,
  endpoint: string,
  options: RequestInit = {}
) {
  const base = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '');
  if (!base) {
    throw new Error('Complete VITE_API_BASE_URL y reinicie Vite');
  }

  const result = await obtenerToken(instance, account);
  const response = await fetch(`${base}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${result.accessToken}`,
      'X-User-Email': account.username,
      ...options.headers,
    },
  });

  const body = await response.text();
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${body}`);
  }

  return body ? JSON.parse(body) : null;
}

export async function consultarDashboard(
  instance: IPublicClientApplication,
  account: AccountInfo
): Promise<DashboardData> {
  return fetchConAuth(instance, account, '/api/dashboard');
}

export async function crearProductoApi(
  instance: IPublicClientApplication,
  account: AccountInfo,
  product: Product
): Promise<Product> {
  return fetchConAuth(instance, account, '/api/catalog/products', {
    method: 'POST',
    body: JSON.stringify(product),
  });
}

export async function actualizarProductoApi(
  instance: IPublicClientApplication,
  account: AccountInfo,
  id: number,
  product: Product
): Promise<Product> {
  return fetchConAuth(instance, account, `/api/catalog/products/${id}`, {
    method: 'PUT',
    body: JSON.stringify(product),
  });
}

export async function eliminarProductoApi(
  instance: IPublicClientApplication,
  account: AccountInfo,
  id: number
): Promise<void> {
  return fetchConAuth(instance, account, `/api/catalog/products/${id}`, {
    method: 'DELETE',
  });
}

export async function crearPedidoApi(
  instance: IPublicClientApplication,
  account: AccountInfo,
  order: Order
): Promise<Order> {
  return fetchConAuth(instance, account, '/api/orders', {
    method: 'POST',
    body: JSON.stringify(order),
  });
}

export async function actualizarEstadoPedidoApi(
  instance: IPublicClientApplication,
  account: AccountInfo,
  id: number,
  status: Order['status']
): Promise<Order> {
  return fetchConAuth(instance, account, `/api/orders/${id}/status`, {
    method: 'PUT',
    body: JSON.stringify({ status }),
  });
}

export async function facturarPedidoApi(
  instance: IPublicClientApplication,
  account: AccountInfo,
  id: number
): Promise<Order> {
  return fetchConAuth(instance, account, `/api/orders/${id}/invoice`, {
    method: 'POST',
  });
}

// ================= REPORTERÍA Y KPIs (ms-pedidos360-report) =================
export async function consultarKpisApi(
  instance: IPublicClientApplication,
  account: AccountInfo,
  range: string = 'all'
): Promise<ReportKpisResponse> {
  return fetchConAuth(instance, account, `/api/report/kpis?range=${range}`);
}

export async function consultarTopProductosApi(
  instance: IPublicClientApplication,
  account: AccountInfo
): Promise<ProductSalesMetric[]> {
  return fetchConAuth(instance, account, '/api/report/top-products');
}

// ================= AUDITORÍA TIMELINE (ms-pedidos360-audit) =================
export async function consultarAuditoriaApi(
  instance: IPublicClientApplication,
  account: AccountInfo,
  filters: { actor?: string; action?: string; entityId?: string } = {}
): Promise<AuditLogEntry[]> {
  const params = new URLSearchParams();
  if (filters.actor) params.set('actor', filters.actor);
  if (filters.action) params.set('action', filters.action);
  if (filters.entityId) params.set('entityId', filters.entityId);
  const qs = params.toString();
  return fetchConAuth(instance, account, `/api/audit${qs ? `?${qs}` : ''}`);
}

export async function consultarTimelinePedidoApi(
  instance: IPublicClientApplication,
  account: AccountInfo,
  orderId: string
): Promise<AuditLogEntry[]> {
  return fetchConAuth(instance, account, `/api/audit/order/${orderId}`);
}

// ================= ADMIN KAFKA & MQ (ms-pedidos360-kafka-admin) =================
export async function consultarKafkaClusterApi(
  instance: IPublicClientApplication,
  account: AccountInfo
): Promise<KafkaClusterInfo> {
  return fetchConAuth(instance, account, '/api/kafka-admin/cluster');
}

export async function consultarKafkaTopicsApi(
  instance: IPublicClientApplication,
  account: AccountInfo
): Promise<KafkaTopicInfo[]> {
  return fetchConAuth(instance, account, '/api/kafka-admin/topics');
}

export async function crearKafkaTopicApi(
  instance: IPublicClientApplication,
  account: AccountInfo,
  payload: { name: string; partitions: number; replicationFactor: number; cleanupPolicy: string; retentionMs: string }
): Promise<any> {
  return fetchConAuth(instance, account, '/api/kafka-admin/topics', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function actualizarConfigKafkaTopicApi(
  instance: IPublicClientApplication,
  account: AccountInfo,
  name: string,
  payload: { cleanupPolicy: string; retentionMs: string }
): Promise<any> {
  return fetchConAuth(instance, account, `/api/kafka-admin/topics/${name}/config`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function eliminarKafkaTopicApi(
  instance: IPublicClientApplication,
  account: AccountInfo,
  name: string
): Promise<any> {
  return fetchConAuth(instance, account, `/api/kafka-admin/topics/${name}`, {
    method: 'DELETE',
  });
}

export async function consultarKafkaConsumerGroupsApi(
  instance: IPublicClientApplication,
  account: AccountInfo
): Promise<KafkaConsumerGroupInfo[]> {
  return fetchConAuth(instance, account, '/api/kafka-admin/consumer-groups');
}

export async function eliminarKafkaConsumerGroupApi(
  instance: IPublicClientApplication,
  account: AccountInfo,
  groupId: string
): Promise<any> {
  return fetchConAuth(instance, account, `/api/kafka-admin/consumer-groups/${groupId}`, {
    method: 'DELETE',
  });
}

export async function consultarRabbitQueuesApi(
  instance: IPublicClientApplication,
  account: AccountInfo
): Promise<any[]> {
  return fetchConAuth(instance, account, '/api/kafka-admin/rabbitmq/queues');
}