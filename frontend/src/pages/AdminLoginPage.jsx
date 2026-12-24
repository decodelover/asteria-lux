import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAdminAuth } from '../hooks/useAdminAuth'

export function AdminLoginPage() {
  const navigate=useNavigate()
  const { signIn }=useAdminAuth()
  const [form,setForm]=useState({email:'',password:''})
  const [message,setMessage]=useState('')
  const [submitting,setSubmitting]=useState(false)
  const [showPassword,setShowPassword]=useState(false)
  const handleChange=e=>setForm(current=>({...current,[e.target.name]:e.target.value}))
  const handleSubmit=async e=>{
    e.preventDefault();setSubmitting(true);setMessage('')
    try{await signIn(form);navigate('/admin',{replace:true})}
    catch(error){setMessage(error.message||'Unable to sign in. Check your details.')}
    finally{setSubmitting(false)}
  }
  return <main className="asteria-admin-login">
    <header className="admin-login-top"><Link to="/" className="admin-sidebar-wordmark"><span>A</span><div><strong>ASTERIA</strong><small>LUXURY HOUSE</small></div></Link><Link to="/" className="admin-return"><i className="bi bi-arrow-left" aria-hidden="true"/> Return to store</Link></header>
    <div className="admin-login-layout">
      <section className="admin-login-editorial"><img src="/images/asteria-campaign.webp" onError={event=>{if(!event.currentTarget.src.endsWith('/images/asteria-editorial.webp'))event.currentTarget.src='/images/asteria-editorial.webp'}} alt="" aria-hidden="true"/><div><p className="admin-kicker">PRIVATE ADMINISTRATION</p><h1>Asteria<br/>Operations.</h1><p>Manage your catalogue, orders and customer records from one workspace.</p></div></section>
      <section className="admin-signin-card"><span className="admin-signin-icon"><i className="bi bi-shield-lock" aria-hidden="true"/></span><p className="admin-kicker">AUTHORIZED ACCESS</p><h2>Admin sign in.</h2><p>Sign in with your administrator account.</p>
        <form onSubmit={handleSubmit}><label><span>Admin email</span><input autoComplete="username" name="email" required type="email" placeholder="Email address" value={form.email} onChange={handleChange}/></label><label><span>Password</span><div className="admin-password-wrap"><input autoComplete="current-password" name="password" required type={showPassword?'text':'password'} placeholder="Enter password" value={form.password} onChange={handleChange}/><button type="button" aria-label={showPassword?'Hide password':'Show password'} onClick={()=>setShowPassword(current=>!current)}><i className={showPassword?'bi bi-eye-slash':'bi bi-eye'} aria-hidden="true"/></button></div></label>
        {message&&<p className="admin-login-error" role="alert">{message}</p>}
        <button type="submit" className="admin-signin-submit" disabled={submitting}>{submitting?'Signing in…':'Sign in'} <i className="bi bi-arrow-right" aria-hidden="true"/></button>
        </form><p className="admin-login-note"><i className="bi bi-lock" aria-hidden="true"/> Restricted to authorized store administrators.</p>
      </section>
    </div><footer>Asteria Luxury House · Operations</footer>
  </main>
}
