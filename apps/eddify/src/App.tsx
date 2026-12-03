import { useEffect } from 'react';
import { RtkMeeting } from '@cloudflare/realtimekit-react-ui';
import { useRealtimeKitClient } from '@cloudflare/realtimekit-react';
import { getConfig } from './core/config';
import { createUrlParamAuth, requestedRole } from './core/auth';

const auth = createUrlParamAuth(window);

function App() {
  const [meeting, initMeeting] = useRealtimeKitClient();

  useEffect(() => {
    const { rtkBaseURI } = getConfig();
    auth
      .getToken(requestedRole(window.location.href))
      .then((authToken) => initMeeting({ authToken, baseURI: rtkBaseURI }));
  }, []);

  return <RtkMeeting meeting={meeting!} />;
}

export default App;
