// The parts of Google Identity Services (accounts.google.com/gsi/client) we use.
interface GoogleIdentity {
  accounts: {
    id: {
      initialize(config: {
        client_id: string;
        callback: (response: { credential: string }) => void;
      }): void;
      renderButton(parent: HTMLElement, options: {
        type?: 'standard' | 'icon';
        theme?: 'outline' | 'filled_blue' | 'filled_black';
        size?: 'large' | 'medium' | 'small';
        text?: 'signin_with' | 'signup_with' | 'continue_with';
        shape?: 'rectangular' | 'pill';
        width?: number;
      }): void;
    };
  };
}

interface Window {
  google?: GoogleIdentity;
}
