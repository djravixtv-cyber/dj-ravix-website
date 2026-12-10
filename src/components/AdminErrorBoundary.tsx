import { Component, type ErrorInfo, type ReactNode } from "react";

interface AdminErrorBoundaryProps {
  sectionName: string;
  children: ReactNode;
}

interface AdminErrorBoundaryState {
  error: Error | null;
}

export default class AdminErrorBoundary extends Component<
  AdminErrorBoundaryProps,
  AdminErrorBoundaryState
> {
  state: AdminErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): AdminErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(
      `Admin dashboard section "${this.props.sectionName}" crashed:`,
      error,
      info.componentStack,
    );
  }

  private handleReset = () => {
    this.setState({ error: null });
  };

  render(): ReactNode {
    if (this.state.error) {
      return (
        <section
          className="admin-section-error"
          role="alert"
          aria-live="assertive"
        >
          <div>
            <h2>{this.props.sectionName} encountered an error</h2>
            <p>
              {this.state.error.message ||
                "An unexpected display error occurred in this section."}
            </p>
          </div>
          <button
            type="button"
            className="admin-button"
            onClick={this.handleReset}
          >
            Try again
          </button>
        </section>
      );
    }

    return this.props.children;
  }
}
