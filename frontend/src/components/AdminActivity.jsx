import { useMemo, useState } from 'react'

function formatDay(key){return new Intl.DateTimeFormat('en-NG',{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(key+'T00:00:00Z'))}
export function AdminActivity({ orders, available }) {
  const [now]=useState(()=>Date.now())
  const days=useMemo(()=>{
    const offset=3600000,day=86400000,today=Math.floor((now+offset)/day)*day
    const list=Array.from({length:7},(_,i)=>({date:new Date(today-(6-i)*day).toISOString().slice(0,10),paid:0,other:0}))
    const byDate=new Map(list.map(d=>[d.date,d]))
    for(const order of orders){const timestamp=new Date(order.createdAt).getTime();if(!Number.isFinite(timestamp))continue;const date=new Date(timestamp+offset).toISOString().slice(0,10);const item=byDate.get(date);if(item)item[order.paymentStatus==='paid'?'paid':'other']++}
    return list
  },[orders,now])
  const maximum=Math.max(1,...days.map(d=>d.paid+d.other))
  const scale=Math.max(4,Math.ceil(maximum/4)*4)
  const total=days.reduce((n,d)=>n+d.paid+d.other,0)
  return <section className="asteria-admin-panel admin-activity-chart" aria-labelledby="admin-activity-heading">
    <div className="admin-chart-heading"><div><p className="admin-kicker">STORE ACTIVITY</p><h2 id="admin-activity-heading">Orders over the last 7 days</h2><p>Daily order records in West Africa Time, grouped by current payment status.</p></div><span className="admin-chart-range"><i className="bi bi-calendar3" aria-hidden="true"/> Last 7 days</span></div>
    {available?<><div className="admin-chart-legend"><span><i className="legend-paid"/> Paid</span><span><i className="legend-other"/> Other orders</span><strong>{total} orders</strong></div><div className="admin-chart-plot" aria-hidden="true"><div className="admin-chart-axis">{[4,3,2,1,0].map(n=><span key={n}>{n*scale/4}</span>)}</div><div className="admin-chart-bars">{days.map(d=><div key={d.date} className="admin-chart-day"><div className="admin-chart-track" title={`${formatDay(d.date)}: ${d.paid} paid, ${d.other} other`}><span className="chart-other" style={{height:(d.other/scale*100)+'%'}}/><span className="chart-paid" style={{height:(d.paid/scale*100)+'%'}}/></div><span>{formatDay(d.date)}</span></div>)}</div></div><p className="admin-chart-note">{total===0?'No orders recorded during this period.':'Payment grouping reflects current status, not historical payment events.'}</p><details className="admin-chart-data"><summary>View daily totals</summary><table><thead><tr><th>Date</th><th>Paid</th><th>Other</th></tr></thead><tbody>{days.map(d=><tr key={d.date}><th scope="row">{formatDay(d.date)}</th><td>{d.paid}</td><td>{d.other}</td></tr>)}</tbody></table></details></>:<p className="admin-chart-note">Order activity is unavailable for this account or has not loaded. No values are estimated.</p>}
  </section>
}
