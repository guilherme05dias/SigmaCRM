import { Component, type ErrorInfo, type ReactNode } from 'react';

interface AppErrorBoundaryProps {
    children: ReactNode;
}

interface AppErrorBoundaryState {
    hasError: boolean;
}

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
    state: AppErrorBoundaryState = { hasError: false };

    static getDerivedStateFromError(): AppErrorBoundaryState {
        return { hasError: true };
    }

    componentDidCatch(error: Error, info: ErrorInfo) {
        console.error('Falha ao renderizar a aplicação.', error, info);
    }

    render() {
        if (!this.state.hasError) return this.props.children;

        return (
            <main className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
                <section role="alert" className="w-full max-w-lg rounded-2xl border border-border bg-surface p-6 sm:p-8">
                    <p className="text-sm font-semibold text-primary">Sigma Atendimento</p>
                    <h1 className="mt-2 text-2xl font-bold text-foreground">Não foi possível abrir esta tela</h1>
                    <p className="mt-3 max-w-prose text-sm leading-6 text-muted-foreground">
                        A aplicação pode ter sido atualizada enquanto esta aba estava aberta. Atualize a página para carregar a versão mais recente.
                    </p>
                    <div className="mt-6 flex flex-wrap gap-3">
                        <button
                            type="button"
                            onClick={() => window.location.reload()}
                            className="min-h-11 rounded-lg bg-primary-solid px-4 py-2 text-sm font-semibold text-primary-solid-fg transition-colors hover:bg-primary-solid-hover"
                        >
                            Atualizar página
                        </button>
                        <button
                            type="button"
                            onClick={() => window.location.assign('/')}
                            className="min-h-11 rounded-lg border border-border bg-surface px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-surface-alt"
                        >
                            Voltar ao início
                        </button>
                    </div>
                </section>
            </main>
        );
    }
}
