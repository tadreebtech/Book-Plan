import { useEffect, useRef, useState } from 'react'
import { currentUser, signOut, type SessionUser } from '../../services/session'
import { SESSION_EXPIRED } from '../../services/api'

type SessionState =
  | { status: 'loading'; user: null }
  | { status: 'error'; user: null; error: unknown }
  | { status: 'ready'; user: SessionUser | null }

export function useSession() {
  const [session, setSession] = useState<SessionState>({ status: 'loading', user: null })
  const [attempt, setAttempt] = useState(0)
  const [leaving, setLeaving] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const channel = useRef<BroadcastChannel | null>(null)

  function retry() {
    setLogoutError('')
    setSession({ status: 'loading', user: null })
    setAttempt((value) => value + 1)
  }

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return
    // Вкладки делят cookie. При смене аккаунта заново проверяем роль на сервере.
    const changes = new BroadcastChannel('bookplan:session')
    channel.current = changes
    changes.onmessage = retry
    return () => {
      channel.current = null
      changes.close()
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    currentUser(controller.signal).then(
      (user) => {
        if (!controller.signal.aborted) setSession({ status: 'ready', user })
      },
      (error) => {
        if (!controller.signal.aborted) setSession({ status: 'error', user: null, error })
      },
    )
    function expired() {
      controller.abort()
      setSession({ status: 'ready', user: null })
    }
    function restored(event: PageTransitionEvent) {
      if (event.persisted) retry()
    }
    window.addEventListener(SESSION_EXPIRED, expired)
    window.addEventListener('pageshow', restored)
    return () => {
      controller.abort()
      window.removeEventListener(SESSION_EXPIRED, expired)
      window.removeEventListener('pageshow', restored)
    }
  }, [attempt])

  async function logout() {
    if (leaving) return
    setLeaving(true)
    setLogoutError('')
    try {
      await signOut()
      channel.current?.postMessage('changed')
      setSession({ status: 'ready', user: null })
      window.location.replace('/')
    } catch {
      setLogoutError('Не удалось выйти. Проверьте соединение и повторите попытку.')
    } finally {
      setLeaving(false)
    }
  }

  return {
    session,
    retry,
    logout,
    leaving,
    logoutError,
    signedIn(user: SessionUser) {
      channel.current?.postMessage('changed')
      setSession({ status: 'ready', user })
    },
  }
}

export type SessionControls = ReturnType<typeof useSession>
