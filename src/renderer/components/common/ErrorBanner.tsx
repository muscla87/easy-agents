import React from 'react';

interface ErrorBannerProps {
  message: string;
  onDismiss?: () => void;
  details?: string;
}

export function ErrorBanner({ message, onDismiss, details }: ErrorBannerProps): React.ReactElement {
  return (
    <div className="error-banner" role="alert" aria-live="assertive">
      <div className="error-banner__content">
        <span className="error-banner__icon" aria-hidden="true">&#x26A0;</span>
        <div className="error-banner__text">
          <p className="error-banner__message">{message}</p>
          {details && <p className="error-banner__details">{details}</p>}
        </div>
      </div>
      {onDismiss && (
        <button
          className="error-banner__dismiss"
          onClick={onDismiss}
          aria-label="Dismiss error"
        >
          &#x2715;
        </button>
      )}
    </div>
  );
}
