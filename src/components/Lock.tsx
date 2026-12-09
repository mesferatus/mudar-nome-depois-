import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'

/** Digital/rosto do celular (app Android). Devolve true se a pessoa confirmou. */
async function biometria(check = false): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false
  try {
    const { BiometricAuth } = await import('@aparajita/capacitor-biometric-auth')
    const info = await BiometricAuth.checkBiometry()
    if (!info.isAvailable) return false
    if (check) return true
    await BiometricAuth.authenticate({ reason: 'Desbloquear o Kairotec', cancelTitle: 'Usar PIN', allowDeviceCredential: true, androidTitle: 'Kairotec', androidSubtitle: 'Use sua digital' })
    return true
  } catch { return false }
}
import { motion } from 'framer-motion'
import { hashPin } from '../lib/extras'
import { KaiFace } from './Kai'

/** Tela de cadeado: pede o PIN ao abrir o app (o hash fica nos ajustes). */
export function Lock({ hash, onOpen, onForget }: { hash: string; onOpen: () => void; onForget: () => void }) {
  const [pin, setPin] = useState(''), [erro, setErro] = useState(false), [bio, setBio] = useState(false)
  useEffect(() => { biometria(true).then(ok => { setBio(ok); if (ok) biometria().then(y => { if (y) onOpen() }) }) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const tecla = async (k: string) => {
    if (k === '⌫') { setPin(p => p.slice(0, -1)); return }
    const p = (pin + k).slice(0, 8); setPin(p); setErro(false)
    if (p.length >= 4 && await hashPin(p) === hash) { onOpen(); return }
    if (p.length === 8) { setErro(true); setPin('') }
  }
  return <motion.div className="lock" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
    tabIndex={-1} ref={el => el?.focus()} onKeyDown={e => { if (/^\d$/.test(e.key)) tecla(e.key); if (e.key === 'Backspace') tecla('⌫') }}>
    <motion.div animate={erro ? { x: [0, -10, 10, -6, 6, 0] } : {}}><KaiFace size={72} mood={erro ? 'wow' : 'happy'} /></motion.div>
    <b>{erro ? 'PIN errado, tenta de novo' : 'Digite seu PIN'}</b>
    <div className="lock-dots">{Array.from({ length: Math.max(4, pin.length) }, (_, i) => <i key={i} className={i < pin.length ? 'on' : ''} />)}</div>
    <div className="lock-pad">{['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((k, i) => k ? <motion.button key={i} whileTap={{ scale: .88 }} onClick={() => tecla(k)}>{k}</motion.button> : <span key={i} />)}</div>
    {bio && <button className="btn sm" onClick={() => biometria().then(y => { if (y) onOpen() })}>👆 Usar digital</button>}
    <button className="btn ghost sm" onClick={() => { if (confirm('Esqueceu o PIN? Ele será removido (seus dados continuam aqui). Defina um novo em Ajustes.')) onForget() }}>Esqueci o PIN</button>
  </motion.div>
}
