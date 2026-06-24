import React, { useState, useEffect, useRef } from 'react';
import { 
  ShoppingCart, 
  Flame, 
  Sparkles, 
  Terminal, 
  Activity, 
  RefreshCw, 
  Layers, 
  Server, 
  Trash, 
  Cpu, 
  ShieldAlert,
  Coins,
  Play,
  Heart,
  Database,
  ExternalLink,
  Info
} from 'lucide-react';

function App() {
  const [activeTab, setActiveTab] = useState('shop'); // 'shop' or 'dashboard'
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState([]);
  const [orders, setOrders] = useState([]);
  
  // API URLs
  const PRODUCT_API = 'http://localhost:8083/api/products';
  const ORDER_API = 'http://localhost:8081/api/orders';
  const PAYMENT_API = 'http://localhost:8082/api/payments';
  const NOTIFICATION_API = 'http://localhost:8084/api/concurrency';

  // Status & Logs States
  const [shopLoading, setShopLoading] = useState(false);
  const [checkoutStatus, setCheckoutStatus] = useState(null);
  const [sysLogs, setSysLogs] = useState([]);
  
  // Developer dashboard variables
  const [paymentConfig, setPaymentConfig] = useState({ latencyMs: 0, failureRate: 0 });
  const [hikaripoolLogs, setHikariPoolLogs] = useState([]);
  const [concurrencyParams, setConcurrencyParams] = useState({ taskCount: 20, mode: 'FIXED', poolSize: 4 });
  const [concurrencyResults, setConcurrencyResults] = useState(null);
  const [concurrencyRunning, setConcurrencyRunning] = useState(false);
  
  // Kafka Events State
  const [kafkaEvents, setKafkaEvents] = useState([]);
  
  // Memory Leak State
  const [jvmStats, setJvmStats] = useState({ leakListSize: 0, allocatedMB: 0, freeMemoryMB: 200, totalMemoryMB: 256, maxMemoryMB: 256 });
  const [leakLoading, setLeakLoading] = useState(false);
  const [deadlockTriggered, setDeadlockTriggered] = useState(false);

  const consoleEndRef = useRef(null);

  // Add a log to system developer logs console
  const addLog = (message, type = 'info') => {
    const timestamp = new Date().toLocaleTimeString();
    setSysLogs(prev => [...prev, { timestamp, message, type }]);
  };

  useEffect(() => {
    if (consoleEndRef.current) {
      consoleEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [sysLogs]);

  // Load Products
  const fetchProducts = async () => {
    setShopLoading(true);
    try {
      addLog('Fetching flower catalog from Product Service (:8083)...');
      const res = await fetch(PRODUCT_API);
      const data = await res.json();
      setProducts(data);
      addLog(`Loaded ${data.length} flowers successfully.`, 'success');
    } catch (err) {
      addLog(`Failed to fetch products: ${err.message}`, 'error');
    } finally {
      setShopLoading(false);
    }
  };

  // Load Orders
  const fetchOrders = async () => {
    try {
      const res = await fetch(ORDER_API);
      const data = await res.json();
      setOrders(data);
    } catch (err) {
      console.error(err);
    }
  };

  // Poll Kafka consumer events
  const fetchKafkaEvents = async () => {
    try {
      const res = await fetch(`${NOTIFICATION_API}/events`);
      const data = await res.json();
      setKafkaEvents(data.reverse()); // latest first
    } catch (err) {
      // Kafka service down, ignore
    }
  };

  // Load Payment Service instability config
  const fetchPaymentConfig = async () => {
    try {
      const res = await fetch(`${PAYMENT_API}/config`);
      const data = await res.json();
      setPaymentConfig(data);
    } catch (err) {
      // payment service down, ignore
    }
  };

  useEffect(() => {
    fetchProducts();
    fetchOrders();
    fetchPaymentConfig();
    
    // Auto-poll Kafka events & orders
    const interval = setInterval(() => {
      fetchKafkaEvents();
      fetchOrders();
    }, 2000);

    return () => clearInterval(interval);
  }, []);

  // Update Payment Instability settings
  const handleUpdatePaymentConfig = async (latency, failure) => {
    try {
      addLog(`Configuring Payment Service (:8082): Latency=${latency}ms, FailureRate=${failure}%`);
      const res = await fetch(`${PAYMENT_API}/configure`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ latencyMs: latency, failureRate: failure })
      });
      const data = await res.json();
      setPaymentConfig(data);
      addLog('Payment settings updated.', 'success');
    } catch (err) {
      addLog(`Failed to update payment config: ${err.message}`, 'error');
    }
  };

  // Add to cart
  const addToCart = (product) => {
    const existing = cart.find(item => item.id === product.id);
    if (existing) {
      setCart(cart.map(item => item.id === product.id ? { ...item, qty: item.qty + 1 } : item));
    } else {
      setCart([...cart, { ...product, qty: 1 }]);
    }
    addLog(`Added ${product.name} to cart.`);
  };

  // Clear item
  const removeFromCart = (id) => {
    setCart(cart.filter(item => item.id !== id));
  };

  // Checkout Handler
  const handleCheckout = async () => {
    if (cart.length === 0) return;
    setCheckoutStatus('processing');
    addLog('Starting Checkout processing in Order Service (:8081)...');

    const item = cart[0]; // For sandbox simplicity, check out first item in detail
    try {
      const payload = {
        productId: item.id,
        productName: item.name,
        quantity: item.qty,
        price: item.price
      };

      const res = await fetch(`${ORDER_API}/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.message || 'Checkout failed');
      }

      const orderResult = await res.json();
      addLog(`Order checkout API complete. Status: ${orderResult.paymentStatus}`, 'success');

      if (orderResult.paymentStatus.startsWith('FAILED')) {
        addLog(`Payment service call rolled back or fallback triggered!`, 'warning');
        setCheckoutStatus({ status: 'fallback', message: orderResult.paymentStatus });
      } else {
        addLog(`PayPal Order ID generated: ${orderResult.paypalOrderId}. Simulating sandbox approval...`, 'success');
        setCheckoutStatus({ 
          status: 'success', 
          paypalUrl: `http://localhost:5173/payment-success?token=${orderResult.paypalOrderId}&mock=true`,
          order: orderResult
        });
        setCart([]); // Clear cart
      }
      fetchProducts(); // Refresh catalog stock
      fetchOrders();
    } catch (err) {
      addLog(`Checkout error: ${err.message}`, 'error');
      setCheckoutStatus({ status: 'error', message: err.message });
    }
  };

  // Simulating Connection Pool Exhaustion (HikariCP)
  // We fire 6 concurrent API calls. Since maximum-pool-size is 5, the 6th call will block and time out (3 seconds limit)
  const triggerPoolExhaustion = () => {
    setHikariPoolLogs([]);
    addLog('Firing 6 concurrent database hold requests. Pool capacity: 5. Connection Timeout: 3s...');
    
    // We make 6 fetch requests
    for (let i = 1; i <= 6; i++) {
      const requestNum = i;
      setHikariPoolLogs(prev => [...prev, `[Request ${requestNum}] Dispatched. Holding connection for 10 seconds...`]);
      
      fetch(`${ORDER_API}/simulate-pool-hold?sleepMs=10000`, { method: 'POST' })
        .then(async res => {
          if (res.ok) {
            setHikariPoolLogs(prev => [...prev, `🟢 [Request ${requestNum}] Completed successfully after 10s.`]);
            addLog(`Request ${requestNum} database hold completed.`, 'success');
          } else {
            const txt = await res.text();
            setHikariPoolLogs(prev => [...prev, `🔴 [Request ${requestNum}] FAILED: ${txt}`]);
            addLog(`Request ${requestNum} failed database hold.`, 'error');
          }
        })
        .catch(err => {
          setHikariPoolLogs(prev => [...prev, `🔴 [Request ${requestNum}] Error: ${err.message}`]);
          addLog(`Request ${requestNum} connection timeout or error.`, 'error');
        });
    }
  };

  // Run Batch Concurrency Playground
  const runConcurrencyPlayground = async () => {
    setConcurrencyRunning(true);
    setConcurrencyResults(null);
    addLog(`Launching Batch Concurrency: ${concurrencyParams.taskCount} tasks with mode ${concurrencyParams.mode}...`);

    try {
      const url = `${NOTIFICATION_API}/run-batch?taskCount=${concurrencyParams.taskCount}&mode=${concurrencyParams.mode}&poolSize=${concurrencyParams.poolSize}`;
      const res = await fetch(url);
      const data = await res.json();
      setConcurrencyResults(data);
      addLog(`Batch completed in ${data.totalTimeMs}ms. Thread Peak/Allocated: ${data.threadsCreated}`, 'success');
    } catch (err) {
      addLog(`Batch processing error: ${err.message}`, 'error');
    } finally {
      setConcurrencyRunning(false);
    }
  };

  // Trigger JVM Memory Leak
  const triggerMemoryLeak = async () => {
    setLeakLoading(true);
    try {
      addLog('Allocating 20MB of memory on Order Service JVM heap...');
      const res = await fetch(`${ORDER_API}/diagnostics/leak`, { method: 'POST' });
      if (!res.ok) throw new Error('Crashed or failed to leak memory');
      const data = await res.json();
      setJvmStats(data);
      addLog(`Leaked total: ${data.allocatedMB}MB. JVM Free Heap: ${data.freeMemoryMB}MB / ${data.maxMemoryMB}MB.`, 'warning');
      
      if (data.freeMemoryMB < 30) {
        addLog('WARNING: JVM Free heap is critically low! Next calls might trigger OutOfMemoryError (OOM) and crash the service generating heap dump.', 'error');
      }
    } catch (err) {
      addLog(`JVM Crash or connection error: ${err.message}. If the service crashed, check the /dumps/ directory for the heap dump file!`, 'error');
    } finally {
      setLeakLoading(false);
    }
  };

  // Clear Memory Leak
  const clearMemoryLeak = async () => {
    try {
      addLog('Requesting JVM static references clearance & GC trigger...');
      const res = await fetch(`${ORDER_API}/diagnostics/leak/clear`, { method: 'POST' });
      const txt = await res.text();
      addLog(txt, 'success');
      setJvmStats({ leakListSize: 0, allocatedMB: 0, freeMemoryMB: 200, totalMemoryMB: 256, maxMemoryMB: 256 });
    } catch (err) {
      addLog(`Failed to clear memory leak: ${err.message}`, 'error');
    }
  };

  // Trigger Thread Deadlock
  const triggerDeadlock = async () => {
    try {
      addLog('Spawning 2 deadlocked threads in Order Service...');
      const res = await fetch(`${ORDER_API}/diagnostics/deadlock`, { method: 'POST' });
      const txt = await res.text();
      setDeadlockTriggered(true);
      addLog(txt, 'warning');
      addLog('Deadlocked threads Sandbox-Deadlock-Thread-1 and Sandbox-Deadlock-Thread-2 will block indefinitely. Perform jstack analysis to inspect!', 'success');
    } catch (err) {
      addLog(`Failed to trigger deadlock: ${err.message}`, 'error');
    }
  };

  // Run Transactional Propagation Test
  const runTransactionalPropagation = async (endpoint, desc) => {
    addLog(`Running transactional demo: ${desc}...`);
    try {
      const res = await fetch(`${ORDER_API}/diagnostics/transactional/${endpoint}?flowerName=PropagationFlower-${System.currentTimeMillis() % 1000}`, { method: 'POST' });
      const txt = await res.text();
      addLog(`Demo Output: ${txt}`, 'info');
      fetchOrders();
    } catch (err) {
      addLog(`Demo execution failed: ${err.message}`, 'error');
    }
  };

  // Total cart amount
  const cartTotal = cart.reduce((sum, item) => sum + (item.price * item.qty), 0);

  return (
    <div className="app-container">
      {/* Header */}
      <header className="header">
        <div className="logo-container">
          <Sparkles className="logo-icon" />
          <div className="logo-text">AURA<span>FLOWERS</span></div>
        </div>
        
        <nav className="nav-links">
          <div 
            className={`nav-link ${activeTab === 'shop' ? 'active' : ''}`}
            onClick={() => setActiveTab('shop')}
          >
            Flower Catalog Shop
          </div>
          <div 
            className={`nav-link ${activeTab === 'dashboard' ? 'active' : ''}`}
            onClick={() => setActiveTab('dashboard')}
          >
            Developer Sandbox Dashboard
          </div>
        </nav>

        <div style={{ display: 'flex', gap: '10px', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          <div>Product API: <span style={{ color: 'var(--success-neon)' }}>:8083</span></div>
          <div>Order API: <span style={{ color: 'var(--success-neon)' }}>:8081</span></div>
          <div>Notification API: <span style={{ color: 'var(--success-neon)' }}>:8084</span></div>
        </div>
      </header>

      {/* Main Content */}
      <main className="main-content">
        
        {/* SHOP TAB */}
        {activeTab === 'shop' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
              <div>
                <h1 className="glow-purple">Premium Flower Shop</h1>
                <p style={{ color: 'var(--text-muted)', marginTop: '0.25rem' }}>Indulge in our selection of neon-infused royal flowers. Ready for delivery.</p>
              </div>
              <button className="btn-secondary" onClick={fetchProducts}>
                <RefreshCw size={16} /> Refresh Stock
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '3fr 1fr', gap: '2rem' }}>
              {/* Product Cards */}
              <div>
                {shopLoading ? (
                  <div style={{ display: 'flex', justifyContent: 'center', margin: '4rem' }}><div className="spinner"></div></div>
                ) : (
                  <div className="catalog-grid">
                    {products.map(prod => (
                      <div className="glass-card" key={prod.id} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                        {/* SVG Floral graphic representing the product */}
                        <div style={{ 
                          height: '180px', 
                          background: 'linear-gradient(45deg, #120924, #1a083a)', 
                          borderRadius: '12px',
                          display: 'flex',
                          justifyContent: 'center',
                          alignItems: 'center',
                          border: '1px solid rgba(157, 78, 221, 0.15)',
                          position: 'relative',
                          overflow: 'hidden'
                        }}>
                          {/* Decorative circle glow */}
                          <div style={{ 
                            position: 'absolute', 
                            width: '100px', 
                            height: '100px', 
                            borderRadius: '50%', 
                            background: 'rgba(157, 78, 221, 0.4)', 
                            filter: 'blur(30px)' 
                          }}></div>
                          <div style={{ textAlign: 'center', zIndex: 1 }}>
                            <div style={{ fontSize: '3rem', filter: 'drop-shadow(0 0 10px var(--primary-purple))' }}>🌸</div>
                            <div style={{ 
                              marginTop: '5px', 
                              fontSize: '0.75rem', 
                              color: 'var(--primary-purple)', 
                              fontWeight: '600',
                              textTransform: 'uppercase',
                              letterSpacing: '1px'
                            }}>
                              Stock: {prod.stock}
                            </div>
                          </div>
                        </div>
                        
                        <div>
                          <h3>{prod.name}</h3>
                          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '0.25rem', minHeight: '40px' }}>
                            {prod.description}
                          </p>
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto' }}>
                          <span style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--success-neon)' }}>
                            £{prod.price.toFixed(2)}
                          </span>
                          <button 
                            className="btn-primary" 
                            onClick={() => addToCart(prod)}
                            disabled={prod.stock <= 0}
                            style={{ padding: '0.5rem 1rem', borderRadius: '20px', fontSize: '0.85rem' }}
                          >
                            <ShoppingCart size={14} /> Add to Cart
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Shopping Cart Sidebar */}
              <div className="glass-card" style={{ height: 'fit-content', position: 'sticky', top: '100px' }}>
                <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', borderBottom: '1px solid rgba(157, 78, 221, 0.15)', paddingBottom: '0.75rem' }}>
                  <ShoppingCart className="glow-purple" size={20} /> Cart
                </h3>

                {cart.length === 0 ? (
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', textAlign: 'center', margin: '2rem 0' }}>Your cart is empty</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}>
                    {cart.map(item => (
                      <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.9rem' }}>
                        <div>
                          <div style={{ fontWeight: '600' }}>{item.name}</div>
                          <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>{item.qty} x £{item.price.toFixed(2)}</div>
                        </div>
                        <button 
                          onClick={() => removeFromCart(item.id)}
                          style={{ background: 'transparent', border: 'none', color: 'var(--error-neon)', cursor: 'pointer' }}
                        >
                          <Trash size={16} />
                        </button>
                      </div>
                    ))}
                    
                    <div style={{ borderTop: '1px solid rgba(157, 78, 221, 0.15)', paddingTop: '0.75rem', marginTop: '0.5rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: '700', fontSize: '1.1rem', marginBottom: '1rem' }}>
                        <span>Total:</span>
                        <span style={{ color: 'var(--success-neon)' }}>£{cartTotal.toFixed(2)}</span>
                      </div>

                      {checkoutStatus === 'processing' ? (
                        <div style={{ display: 'flex', justifyContent: 'center', margin: '1rem' }}><div className="spinner"></div></div>
                      ) : (
                        <button className="btn-primary" style={{ width: '100%' }} onClick={handleCheckout}>
                          Checkout Order
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Checkout Result Alert */}
                {checkoutStatus && checkoutStatus !== 'processing' && (
                  <div style={{ 
                    marginTop: '1.5rem', 
                    padding: '1rem', 
                    borderRadius: '8px', 
                    border: '1px solid',
                    fontSize: '0.85rem',
                    background: checkoutStatus.status === 'success' ? 'rgba(0, 245, 212, 0.1)' : 'rgba(255, 0, 127, 0.1)',
                    borderColor: checkoutStatus.status === 'success' ? 'var(--success-neon)' : 'var(--error-neon)'
                  }}>
                    {checkoutStatus.status === 'success' ? (
                      <div>
                        <div style={{ fontWeight: '700', color: 'var(--success-neon)' }}>Order Created! (Pending PayPal)</div>
                        <p style={{ marginTop: '0.25rem', color: 'var(--text-muted)' }}>
                          Click the link below to open sandbox checkout window:
                        </p>
                        <a 
                          href={checkoutStatus.paypalUrl} 
                          target="_blank" 
                          rel="noreferrer" 
                          style={{ color: '#fff', textDecoration: 'underline', display: 'flex', alignItems: 'center', gap: '3px', marginTop: '0.5rem', fontWeight: '600' }}
                        >
                          Pay Sandbox Invoice <ExternalLink size={12} />
                        </a>
                      </div>
                    ) : (
                      <div>
                        <div style={{ fontWeight: '700', color: 'var(--warn-neon)' }}>Payment Failed/Bypassed!</div>
                        <p style={{ marginTop: '0.25rem' }}>{checkoutStatus.message}</p>
                      </div>
                    )}
                    <button 
                      onClick={() => setCheckoutStatus(null)} 
                      style={{ marginTop: '0.5rem', background: 'transparent', border: 'none', color: '#fff', textDecoration: 'underline', cursor: 'pointer', fontSize: '0.75rem' }}
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Recent Orders List */}
            <div className="glass-card" style={{ marginTop: '3rem' }}>
              <h3 style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Database size={18} className="glow-purple" /> Order Database Records (:8081)
              </h3>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid rgba(157, 78, 221, 0.2)', color: 'var(--text-muted)' }}>
                      <th style={{ padding: '0.75rem' }}>Order ID</th>
                      <th style={{ padding: '0.75rem' }}>Product Name</th>
                      <th style={{ padding: '0.75rem' }}>Qty</th>
                      <th style={{ padding: '0.75rem' }}>Total Price</th>
                      <th style={{ padding: '0.75rem' }}>PayPal Order ID</th>
                      <th style={{ padding: '0.75rem' }}>Payment Status</th>
                      <th style={{ padding: '0.75rem' }}>Timestamp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.slice(-5).reverse().map(order => (
                      <tr key={order.id} style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.05)' }}>
                        <td style={{ padding: '0.75rem', fontWeight: '600' }}>#{order.id}</td>
                        <td style={{ padding: '0.75rem' }}>{order.productName}</td>
                        <td style={{ padding: '0.75rem' }}>{order.quantity}</td>
                        <td style={{ padding: '0.75rem', color: 'var(--success-neon)' }}>£{order.totalPrice.toFixed(2)}</td>
                        <td style={{ padding: '0.75rem', fontFamily: 'monospace' }}>{order.paypalOrderId || 'N/A'}</td>
                        <td style={{ padding: '0.75rem' }}>
                          <span style={{ 
                            padding: '0.25rem 0.5rem', 
                            borderRadius: '4px',
                            fontWeight: '600',
                            fontSize: '0.75rem',
                            background: order.paymentStatus.includes('PAID') ? 'rgba(0,245,212,0.1)' : order.paymentStatus.includes('FAILED') ? 'rgba(255,0,127,0.1)' : 'rgba(255,183,3,0.1)',
                            color: order.paymentStatus.includes('PAID') ? 'var(--success-neon)' : order.paymentStatus.includes('FAILED') ? 'var(--error-neon)' : 'var(--warn-neon)'
                          }}>
                            {order.paymentStatus}
                          </span>
                        </td>
                        <td style={{ padding: '0.75rem', color: 'var(--text-muted)' }}>{new Date(order.createdAt).toLocaleTimeString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* DEVELOPER DASHBOARD TAB */}
        {activeTab === 'dashboard' && (
          <div>
            <div style={{ marginBottom: '2rem' }}>
              <h1 className="glow-purple">Developer Sandbox Dashboard</h1>
              <p style={{ color: 'var(--text-muted)' }}>Trigger and monitor complex microservice patterns, thread configurations, and OOM heap issues.</p>
            </div>

            <div className="dashboard-grid">
              
              {/* Resilience4j & Payment Instability panel */}
              <div className="glass-card">
                <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                  <Flame size={18} className="glow-purple" /> Resilience4j Circuit Breaker Panel
                </h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1rem' }}>
                  Modify the mock latency and server errors in the Payment Gateway (:8082) and monitor how Resilience4j transitions from CLOSED to OPEN in the Order Service (:8081).
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div style={{ display: 'flex', gap: '1rem' }}>
                    <div style={{ flex: 1 }}>
                      <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Mock Gateway Latency (ms)</label>
                      <input 
                        type="number" 
                        value={paymentConfig.latencyMs}
                        onChange={(e) => setPaymentConfig({ ...paymentConfig, latencyMs: parseInt(e.target.value) })}
                        style={{ width: '100%', padding: '0.5rem', background: '#000', border: '1px solid #333', color: '#fff', borderRadius: '8px', marginTop: '0.25rem' }}
                      />
                    </div>
                    <div style={{ flex: 1 }}>
                      <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Mock Gateway Failure Rate (%)</label>
                      <input 
                        type="number" 
                        min="0"
                        max="100"
                        value={paymentConfig.failureRate}
                        onChange={(e) => setPaymentConfig({ ...paymentConfig, failureRate: parseInt(e.target.value) })}
                        style={{ width: '100%', padding: '0.5rem', background: '#000', border: '1px solid #333', color: '#fff', borderRadius: '8px', marginTop: '0.25rem' }}
                      />
                    </div>
                  </div>

                  <button 
                    className="btn-primary" 
                    onClick={() => handleUpdatePaymentConfig(paymentConfig.latencyMs, paymentConfig.failureRate)}
                  >
                    Apply Gateway Instability
                  </button>

                  <div style={{ borderTop: '1px solid rgba(157, 78, 221, 0.1)', paddingTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.85rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>Current Gateway Delay:</span>
                      <span style={{ color: paymentConfig.latencyMs > 2000 ? 'var(--warn-neon)' : 'var(--success-neon)', fontWeight: '600' }}>
                        {paymentConfig.latencyMs}ms {paymentConfig.latencyMs > 2000 ? '(Triggers CB Slow Call)' : ''}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>Current Gateway Error Rate:</span>
                      <span style={{ color: paymentConfig.failureRate > 0 ? 'var(--error-neon)' : 'var(--success-neon)', fontWeight: '600' }}>
                        {paymentConfig.failureRate}%
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* HikariCP Database Connection Pool Exhaustion panel */}
              <div className="glass-card">
                <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                  <Database size={18} className="glow-purple" /> HikariCP Pool Exhaustion Simulator
                </h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1rem' }}>
                  The Order Service is configured with a <strong>maximum-pool-size of 5</strong> and a <strong>connection-timeout of 3 seconds</strong>. Clicking below triggers 6 concurrent requests that hold connections for 10 seconds. Observe the 6th call fail on timeout!
                </p>

                <button className="btn-primary" onClick={triggerPoolExhaustion}>
                  <Play size={14} /> Dispatch 6 Concurrent Hold Requests
                </button>

                <div className="code-console" style={{ height: '140px', fontSize: '0.75rem' }}>
                  {hikaripoolLogs.length === 0 ? (
                    <div style={{ color: '#666' }}>Ready. Click button to begin pool allocation test...</div>
                  ) : (
                    hikaripoolLogs.map((log, idx) => (
                      <div key={idx} className="console-line">{log}</div>
                    ))
                  )}
                </div>
              </div>

              {/* Concurrency & Multi-threading Playground */}
              <div className="glass-card" style={{ gridColumn: 'span 2' }}>
                <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                  <Cpu size={18} className="glow-purple" /> Concurrency & Threading Playground (:8084)
                </h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1rem' }}>
                  Trigger bulk notification processing using different thread executors. Compare speeds and trace exact thread names returned.
                </p>

                <div style={{ display: 'flex', gap: '1rem', alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: '1.5rem' }}>
                  <div>
                    <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Tasks Count</label>
                    <input 
                      type="number" 
                      value={concurrencyParams.taskCount}
                      onChange={(e) => setConcurrencyParams({ ...concurrencyParams, taskCount: parseInt(e.target.value) })}
                      style={{ width: '100px', padding: '0.5rem', background: '#000', border: '1px solid #333', color: '#fff', borderRadius: '8px', marginTop: '0.25rem' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Executor Mode</label>
                    <select 
                      value={concurrencyParams.mode}
                      onChange={(e) => setConcurrencyParams({ ...concurrencyParams, mode: e.target.value })}
                      style={{ width: '220px', padding: '0.5rem', background: '#000', border: '1px solid #333', color: '#fff', borderRadius: '8px', marginTop: '0.25rem' }}
                    >
                      <option value="MANUAL">Manual Threads (Thread.join())</option>
                      <option value="FIXED">FixedThreadPool (Reusable threads)</option>
                      <option value="CACHED">CachedThreadPool (Spikes dynamically)</option>
                      <option value="CF_PIPELINE">CompletableFuture (Async Pipelines)</option>
                    </select>
                  </div>
                  {concurrencyParams.mode === 'FIXED' && (
                    <div>
                      <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Pool Size</label>
                      <input 
                        type="number" 
                        value={concurrencyParams.poolSize}
                        onChange={(e) => setConcurrencyParams({ ...concurrencyParams, poolSize: parseInt(e.target.value) })}
                        style={{ width: '80px', padding: '0.5rem', background: '#000', border: '1px solid #333', color: '#fff', borderRadius: '8px', marginTop: '0.25rem' }}
                      />
                    </div>
                  )}
                  <button 
                    className="btn-primary" 
                    onClick={runConcurrencyPlayground}
                    disabled={concurrencyRunning}
                  >
                    {concurrencyRunning ? <div className="spinner" /> : <Play size={14} />} Run Concurrency Test
                  </button>
                </div>

                {concurrencyResults && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '1.5rem', borderTop: '1px solid rgba(157, 78, 221, 0.1)', paddingTop: '1.5rem' }}>
                    <div>
                      <h4>Performance Stats</h4>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '1rem', fontSize: '0.85rem' }}>
                        <div style={{ background: 'rgba(255,255,255,0.03)', padding: '0.75rem', borderRadius: '8px' }}>
                          <div style={{ color: 'var(--text-muted)' }}>Mode</div>
                          <div style={{ fontSize: '1.1rem', fontWeight: '700', color: 'var(--primary-purple)', marginTop: '0.25rem' }}>{concurrencyResults.mode}</div>
                        </div>
                        <div style={{ background: 'rgba(255,255,255,0.03)', padding: '0.75rem', borderRadius: '8px' }}>
                          <div style={{ color: 'var(--text-muted)' }}>Total Exec Time</div>
                          <div style={{ fontSize: '1.1rem', fontWeight: '700', color: 'var(--success-neon)', marginTop: '0.25rem' }}>{concurrencyResults.totalTimeMs}ms</div>
                        </div>
                        <div style={{ background: 'rgba(255,255,255,0.03)', padding: '0.75rem', borderRadius: '8px' }}>
                          <div style={{ color: 'var(--text-muted)' }}>Threads Created / Active Peak</div>
                          <div style={{ fontSize: '1.1rem', fontWeight: '700', color: 'var(--warn-neon)', marginTop: '0.25rem' }}>{concurrencyResults.threadsCreated}</div>
                        </div>
                      </div>
                    </div>
                    <div>
                      <h4>Thread Execution Logs</h4>
                      <div className="code-console" style={{ height: '220px', overflowY: 'auto', fontSize: '0.75rem' }}>
                        {concurrencyResults.logs.map((log, idx) => (
                          <div key={idx} className="console-line">
                            <span style={{ color: 'var(--primary-purple)', fontWeight: '600' }}>[{log.taskId}]</span>{' '}
                            <span>Thread: <span style={{ color: '#fff', fontWeight: '500' }}>{log.threadName}</span></span>{' '}
                            <span>Time: <span style={{ color: 'var(--success-neon)' }}>{log.durationMs}ms</span></span>{' '}
                            <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>- {log.stepLogs}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* JVM Memory Leak & Deadlock Simulator */}
              <div className="glass-card">
                <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                  <ShieldAlert size={18} className="glow-purple" /> Memory & JVM Troubleshooting Suite
                </h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1rem' }}>
                  Intentionally leak heap memory to observe garbage collection failures or spawn threads in a deadlock state.
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button 
                      className="btn-primary" 
                      onClick={triggerMemoryLeak}
                      disabled={leakLoading}
                      style={{ flex: 1, background: 'linear-gradient(135deg, var(--error-neon), #ff007f)' }}
                    >
                      Leak 20MB Heap Memory
                    </button>
                    <button className="btn-secondary" onClick={clearMemoryLeak} style={{ flex: 1 }}>
                      Clear Leak & GC
                    </button>
                  </div>

                  <button 
                    className="btn-secondary" 
                    onClick={triggerDeadlock}
                    disabled={deadlockTriggered}
                    style={{ borderColor: 'var(--warn-neon)', color: '#fff' }}
                  >
                    Trigger Thread Deadlock (Hold 2 Locks)
                  </button>

                  <div style={{ borderTop: '1px solid rgba(157, 78, 221, 0.1)', paddingTop: '1rem', fontSize: '0.85rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
                      <span>Leaked Array Cache Blocks:</span>
                      <span style={{ fontWeight: '600', color: jvmStats.leakListSize > 0 ? 'var(--error-neon)' : 'var(--success-neon)' }}>
                        {jvmStats.leakListSize} objects ({jvmStats.allocatedMB}MB)
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>Deadlock Status:</span>
                      <span style={{ fontWeight: '600', color: deadlockTriggered ? 'var(--error-neon)' : 'var(--success-neon)' }}>
                        {deadlockTriggered ? 'DEADLOCKED (Sandbox-Deadlock-Threads Active)' : 'CLEAN'}
                      </span>
                    </div>
                    
                    {/* Visual memory progress bar */}
                    <div style={{ marginTop: '1rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>
                        <span>JVM Memory Usage (Sandbox Heap limit ~256MB)</span>
                        <span>{jvmStats.maxMemoryMB - jvmStats.freeMemoryMB}MB / {jvmStats.maxMemoryMB}MB</span>
                      </div>
                      <div style={{ width: '100%', height: '8px', background: '#000', borderRadius: '4px', overflow: 'hidden', border: '1px solid #222' }}>
                        <div style={{ 
                          width: `${((jvmStats.maxMemoryMB - jvmStats.freeMemoryMB) / jvmStats.maxMemoryMB) * 100}%`, 
                          height: '100%', 
                          background: 'linear-gradient(90deg, var(--success-neon), var(--primary-purple), var(--error-neon))',
                          transition: 'width 0.5s ease'
                        }} />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Spring Boot @Transactional Demos */}
              <div className="glass-card">
                <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                  <Server size={18} className="glow-purple" /> Spring Boot Transactional Demos
                </h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1rem' }}>
                  Trigger custom endpoint transactions to verify propagation behaviors, rollbacks, and self-invocation limitations.
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <button 
                    className="btn-secondary" 
                    onClick={() => runTransactionalPropagation('required-rollback', 'REQUIRED outer rolls back inner REQUIRED')}
                    style={{ fontSize: '0.8rem', padding: '0.5rem 1rem', justifyContent: 'flex-start' }}
                  >
                    💥 REQUIRED Rollback Demo (Both fail)
                  </button>
                  <button 
                    className="btn-secondary" 
                    onClick={() => runTransactionalPropagation('requires-new-rollback', 'REQUIRES_NEW inner persists while outer REQUIRED rolls back')}
                    style={{ fontSize: '0.8rem', padding: '0.5rem 1rem', justifyContent: 'flex-start' }}
                  >
                    ⚡ REQUIRES_NEW Demo (Audit Log persists)
                  </button>
                  <button 
                    className="btn-secondary" 
                    onClick={() => runTransactionalPropagation('checked-no-rollback', 'Checked Exception does not rollback by default')}
                    style={{ fontSize: '0.8rem', padding: '0.5rem 1rem', justifyContent: 'flex-start' }}
                  >
                    📖 Checked Exception (Default: NO Rollback)
                  </button>
                  <button 
                    className="btn-secondary" 
                    onClick={() => runTransactionalPropagation('checked-rollback-with-rollbackfor', 'Checked Exception with rollbackFor = Exception.class')}
                    style={{ fontSize: '0.8rem', padding: '0.5rem 1rem', justifyContent: 'flex-start' }}
                  >
                    📖 Checked Exception with rollbackFor (Rolls back)
                  </button>
                  <button 
                    className="btn-secondary" 
                    onClick={() => runTransactionalPropagation('self-invocation', 'Self-invocation bypasses transactional proxy')}
                    style={{ fontSize: '0.8rem', padding: '0.5rem 1rem', justifyContent: 'flex-start' }}
                  >
                    ⚠️ Self-Invocation Proxy Bypass (Commit despite error)
                  </button>
                </div>
              </div>

              {/* Kafka Consumer Message Center */}
              <div className="glass-card" style={{ gridColumn: 'span 2' }}>
                <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                  <Layers size={18} className="glow-purple" /> Kafka Order Event Stream (:9092 Topic)
                </h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '0.5rem' }}>
                  Consumed messages in <strong>notification-service</strong> listening to topic <code>order-events</code>:
                </p>

                <div className="code-console" style={{ height: '150px' }}>
                  {kafkaEvents.length === 0 ? (
                    <div style={{ color: '#555' }}>Awaiting Kafka messages. Place an order in the Flower Catalog to publish events...</div>
                  ) : (
                    kafkaEvents.map((evt, idx) => (
                      <div key={idx} className="console-line">
                        <span style={{ color: '#fff' }}>[{idx + 1}]</span> consumed: <span style={{ color: 'var(--success-neon)' }}>{evt}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Sandbox Logs console */}
              <div className="glass-card" style={{ gridColumn: 'span 2' }}>
                <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                  <Terminal size={18} className="glow-purple" /> Developer Logs Console
                </h3>
                <div className="code-console" style={{ height: '180px' }}>
                  {sysLogs.length === 0 && <div style={{ color: '#555' }}>Console initialized. Perform actions to view live diagnostic logs.</div>}
                  {sysLogs.map((log, index) => (
                    <div key={index} className="console-line">
                      <span className="console-timestamp">[{log.timestamp}]</span>
                      <span style={{ 
                        color: log.type === 'error' ? 'var(--error-neon)' : 
                               log.type === 'success' ? 'var(--success-neon)' : 
                               log.type === 'warning' ? 'var(--warn-neon)' : '#fff' 
                      }}>
                        {log.message}
                      </span>
                    </div>
                  ))}
                  <div ref={consoleEndRef} />
                </div>
              </div>

            </div>
          </div>
        )}
      </main>

      <footer style={{ borderTop: '1px solid rgba(157, 78, 221, 0.1)', padding: '2rem', textAlign: 'center', fontSize: '0.85rem', color: 'var(--text-muted)', background: '#05030a' }}>
        <p>© 2026 Aura Flowers E-Commerce Sandbox. Powered by Spring Boot, Apache Kafka KRaft, and React.</p>
        <p style={{ marginTop: '0.5rem' }}>Designed to study Advanced Multi-threading, JVM Memory Leaks, Circuit Breakers, and Database Connection Pools.</p>
      </footer>
    </div>
  );
}

export default App;
