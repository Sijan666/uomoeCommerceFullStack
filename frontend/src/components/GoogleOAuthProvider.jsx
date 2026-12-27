import React from "react";

const GoogleOAuthProvider = ({ clientId, children }) => {
  // Store the client ID for use by child components (e.g., Login/Register)
  React.useEffect(() => {
    // In a real app you might initialise the Google Identity SDK here
    window.gapi.load("auth2", () => {
      const auth2 = gapi.auth2.init({ client_id: clientId });
      // attach to window for child components
      window.googleAuth2 = auth2;
    });
  }, [clientId]);

  return <>{children}</>;
};

export default GoogleOAuthProvider;