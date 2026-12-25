import { useEffect, useRef, useState } from 'react'
import { GOOGLE_CLIENT_ID } from './config.js'

export default function GoogleButton({ onToken }) {
  const box = useRef(null)
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    let tries = 0
    const t = setInterval(() => {
      const id = window.google?.accounts?.id
      if (id && box.current) {
        clearInterval(t)
        setSlow(false)
        id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: (r) => onToken(r.credential) })
        id.renderButton(box.current, { theme: 'outline', size: 'large', text: 'signin_with', width: 280 })
      } else if (++tries === 40) setSlow(true)
    }, 200)
    return () => clearInterval(t)
  }, [onToken])
  return <><h2>Sign in to start</h2><div ref={box} className="google" />{slow && <p className="error" role="alert">Google sign-in has not loaded. Turn off any ad blocker, then reload the page.</p>}</>
}
