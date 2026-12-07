import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

type SectionErrorBoundaryProps = {
  /** Names the section in the message, for example "faculty reports". */
  label: string;
  /** Called after the section resets, for example to refetch its data. */
  onRetry?: () => void;
  children: ReactNode;
};

/**
 * Keeps a rendering error inside one section instead of replacing the whole
 * application with the startup error screen. "Try again" re-renders the section.
 */
export class SectionErrorBoundary extends Component<
  SectionErrorBoundaryProps,
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`Rendering ${this.props.label} failed:`, error, info);
  }

  private retry = () => {
    this.setState({ hasError: false });
    this.props.onRetry?.();
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div
        role="alert"
        className="rounded-md border border-destructive/30 bg-card px-4 py-6 text-sm"
      >
        <p className="font-medium text-destructive">
          The {this.props.label} could not be displayed.
        </p>
        <p className="mt-1 text-muted-foreground">
          The rest of the page still works. Try again, or reload the page if the
          problem continues.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-3"
          onClick={this.retry}
        >
          Try again
        </Button>
      </div>
    );
  }
}
