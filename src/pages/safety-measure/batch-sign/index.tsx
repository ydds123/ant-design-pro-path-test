import Handling from '../handling';
import { Frame, useScene } from '../shared';
import { states } from './data';
export default function BatchSign() {
  const [scene, setScene] = useScene(states);
  return (
    <Frame page="P11" states={states} scene={scene} onScene={setScene}>
      <Handling key={scene} preview={{ page: 'P11', scene }} />
    </Frame>
  );
}
