import { useEffect, useState } from 'react'
import { createClient } from '@supabase/supabase-js'
import Backtest, { type BacktestReport } from './Backtest'

const project = 'https://wpjdmcmzhejihguscnaq.supabase.co'
const publicKey = 'sb_publishable_7ymTdU5RyIAn6uVVgRVxcA_OIOA5i_f'
const auth = createClient(project, publicKey, {
  auth: { flowType: 'pkce', storageKey: 'bsk-admin-auth' }
}).auth

export default function Admin() {
  const [signedIn, setSignedIn] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [report, setReport] = useState<BacktestReport>()
  useEffect(() => {
    const controller = new AbortController()
    let activeRequest: AbortController | undefined
    const { data: { subscription } } = auth.onAuthStateChange((_event, session) => {
      if (controller.signal.aborted) return
      activeRequest?.abort()
      setSignedIn(!!session)
      setReport(undefined)
      setError('')
      if (!session) {
        setLoading(false)
        return
      }
      const request = activeRequest = new AbortController()
      setLoading(true)
      void fetch(project + '/functions/v1/bsk-admin-backtest', {
        headers: { apikey: publicKey, Authorization: 'Bearer ' + session.access_token },
        signal: AbortSignal.any([controller.signal, request.signal, AbortSignal.timeout(15000)])
      }).then(async response => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Não foi possível abrir o Backtest.')
        if (!controller.signal.aborted && !request.signal.aborted) setReport(data)
      }).catch(error => {
        if (!controller.signal.aborted && !request.signal.aborted) setError(error.message)
      }).finally(() => {
        if (!controller.signal.aborted && !request.signal.aborted) setLoading(false)
      })
    })
    return () => { controller.abort(); subscription.unsubscribe() }
  }, [])

  async function signIn() {
    setError('')
    sessionStorage.setItem('bsk-admin-return', '1')
    const redirectTo = new URL(import.meta.env.BASE_URL, window.location.origin).href
    const { error } = await auth.signInWithOAuth({ provider: 'github', options: { redirectTo } })
    if (error) setError('Não foi possível iniciar o login com GitHub.')
  }

  return <div className="history-view">
    <section className="stat-tile">
      <h2>Backtest</h2>
      {loading ? <p role="status">Verificando acesso…</p> : signedIn
        ? <button type="button" className="refresh-btn" onClick={async () => {
          const { error } = await auth.signOut({ scope: 'local' })
          if (error) setError('Não foi possível encerrar a sessão.')
        }}>Sair</button>
        : <button type="button" className="refresh-btn" onClick={signIn}>Entrar com GitHub</button>}
      {error && <p role="alert">{error}</p>}
    </section>
    {report && <Backtest report={report}/>}
  </div>
}
