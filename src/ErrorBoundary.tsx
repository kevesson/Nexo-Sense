import { Component, type ReactNode } from 'react'
import { t } from './i18n'

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="narrow">
        <h1>{t('Não foi possível abrir seus dados')}</h1>
        <p>
          {t('Recarregue a página. Se continuar, veja se o navegador está em modo privado ou bloqueando o armazenamento deste site.')}
        </p>
        <button className="primary" onClick={() => location.reload()}>
          {t('Recarregar')}
        </button>
      </main>
    )
  }
}
