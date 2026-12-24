import { Component, type ReactNode } from 'react'

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="narrow">
        <h1>Não foi possível abrir seus dados</h1>
        <p>
          Recarregue a página. Se continuar, veja se o navegador está em modo privado ou bloqueando o
          armazenamento deste site.
        </p>
        <button className="primary" onClick={() => location.reload()}>
          Recarregar
        </button>
      </main>
    )
  }
}
