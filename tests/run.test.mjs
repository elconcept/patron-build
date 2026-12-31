import test from 'node:test';
import { strict as assert } from 'node:assert';
import { steps, executeSteps } from './e2e/steps.mjs';

const ORDER = [...steps];
const TOTAL = ORDER.length;
const LAST = ORDER[TOTAL - 1];

test('steps ma 19 nazw, ostatnia to cleanup, lista zamrożona', () => {
  assert.equal(Object.isFrozen(steps), true);
  assert.equal(TOTAL, 19);
  assert.equal(LAST, 'cleanup');
  assert.equal(new Set(ORDER).size, TOTAL);
});

const makeActions = (overrides = {}) => {
  const actions = {};
  for (const name of ORDER) {
    actions[name] = overrides[name] ?? (async () => true);
  }
  return actions;
};

test('wykonuje wszystkie kroki po kolei, emituje każdy sukces i zwraca 19 nazw (bez signalu)', async () => {
  const emitted = [];
  const callOrder = [];
  const received = [];
  const actions = makeActions();
  for (const name of ORDER) {
    actions[name] = (completed) => {
      callOrder.push(name);
      received.push([...completed]);
      return true;
    };
  }
  const result = await executeSteps(actions, (name) => emitted.push(name));
  assert.deepEqual(result, ORDER);
  assert.deepEqual(callOrder, ORDER);
  assert.deepEqual(emitted, ORDER);
  for (let i = 0; i < TOTAL; i++) {
    assert.deepEqual(received[i], ORDER.slice(0, i), `krok ${ORDER[i]} dostał poprzednie nazwy`);
  }
});

test('odrzuca gdy w actions brakuje nazwy kroku', async () => {
  const actions = makeActions();
  delete actions[LAST];
  await assert.rejects(executeSteps(actions, () => {}));
});

test('odrzuca gdy actions zawiera dodatkową nazwę spoza listy kroków', async () => {
  const actions = makeActions();
  actions['krok-niez-rejestru'] = async () => true;
  await assert.rejects(executeSteps(actions, () => {}));
});

test('odrzuca gdy wartość kroku nie jest funkcją', async () => {
  const actions = makeActions();
  actions['images'] = 'nie-funkcja';
  await assert.rejects(executeSteps(actions, () => {}));
});

test('odrzuca gdy actions nie jest obiektem', async () => {
  await assert.rejects(executeSteps(null, () => {}));
  await assert.rejects(executeSteps(undefined, () => {}));
});

test('rzut synchroniczny w kroku scan odrzuca przebieg: cleanup raz, kolejne kroki pominięte, brak powtórzeń, bez wycieku markera prywatnego', async () => {
  const MARKER = 'PB-068-PRYWATNY-MARKER-001';
  const scanIdx = ORDER.indexOf('scan');
  const callOrder = [];
  let cleanupCalls = 0;
  const actions = makeActions();
  actions['scan'] = (completed) => {
    callOrder.push('scan');
    throw new Error('błąd źródłowy: ' + MARKER);
  };
  actions[LAST] = () => {
    cleanupCalls++;
    return true;
  };
  for (const name of ORDER) {
    if (name === 'scan' || name === LAST) continue;
    const orig = actions[name];
    actions[name] = (completed) => {
      callOrder.push(name);
      return orig(completed);
    };
  }
  await assert.rejects(
    executeSteps(actions, () => {}),
    (err) => {
      assert.ok(!String(err).includes(MARKER), 'odrzucenie ujawnia prywatną wiadomość źródłową');
      return true;
    }
  );
  assert.deepEqual(callOrder, ORDER.slice(0, scanIdx + 1));
  assert.equal(cleanupCalls, 1);
});

test('zwrot false z kroku retrieval odrzuca przebieg: cleanup raz, kolejne kroki pominięte, brak powtórzeń', async () => {
  const retrievalIdx = ORDER.indexOf('retrieval');
  const callOrder = [];
  let cleanupCalls = 0;
  const actions = makeActions();
  actions['retrieval'] = (completed) => {
    callOrder.push('retrieval');
    return false;
  };
  actions[LAST] = () => {
    cleanupCalls++;
    return true;
  };
  for (const name of ORDER) {
    if (name === 'retrieval' || name === LAST) continue;
    const orig = actions[name];
    actions[name] = (completed) => {
      callOrder.push(name);
      return orig(completed);
    };
  }
  await assert.rejects(executeSteps(actions, () => {}));
  assert.deepEqual(callOrder, ORDER.slice(0, retrievalIdx + 1));
  assert.equal(cleanupCalls, 1);
});

test('odrzucenie obietnicy w kroku chats odrzuca przebieg: cleanup raz, kolejne kroki pominięte, brak powtórzeń', async () => {
  const chatsIdx = ORDER.indexOf('chats');
  const callOrder = [];
  let cleanupCalls = 0;
  const actions = makeActions();
  actions['chats'] = async (completed) => {
    callOrder.push('chats');
    throw new Error('krok chats odrzucony');
  };
  actions[LAST] = () => {
    cleanupCalls++;
    return true;
  };
  for (const name of ORDER) {
    if (name === 'chats' || name === LAST) continue;
    const orig = actions[name];
    actions[name] = (completed) => {
      callOrder.push(name);
      return orig(completed);
    };
  }
  await assert.rejects(executeSteps(actions, () => {}));
  assert.deepEqual(callOrder, ORDER.slice(0, chatsIdx + 1));
  assert.equal(cleanupCalls, 1);
});

test('błąd samego cleanup odrzuca przebieg, cleanup wykonany dokładnie raz', async () => {
  let cleanupCalls = 0;
  const actions = makeActions();
  actions[LAST] = () => {
    cleanupCalls++;
    throw new Error('cleanup nie powiódł się');
  };
  await assert.rejects(executeSteps(actions, () => {}));
  assert.equal(cleanupCalls, 1);
});

test('zwrot false przez cleanup odrzuca przebieg, cleanup wykonany dokładnie raz', async () => {
  let cleanupCalls = 0;
  const actions = makeActions();
  actions[LAST] = () => {
    cleanupCalls++;
    return false;
  };
  await assert.rejects(executeSteps(actions, () => {}));
  assert.equal(cleanupCalls, 1);
});

test('abort przed startem odrzuca bez kroków regularnych, cleanup raz', async () => {
  const controller = new AbortController();
  controller.abort();
  const actions = makeActions();
  let regularCalls = 0;
  let cleanupCalls = 0;
  for (const name of ORDER) {
    if (name === LAST) {
      actions[name] = () => {
        cleanupCalls++;
        return true;
      };
    } else {
      actions[name] = () => {
        regularCalls++;
        return true;
      };
    }
  }
  await assert.rejects(executeSteps(actions, () => {}, controller.signal));
  assert.equal(regularCalls, 0);
  assert.equal(cleanupCalls, 1);
});

test('abort w trakcie wykonywania przerywa przebieg i odrzuca, cleanup raz', async () => {
  const controller = new AbortController();
  const actions = makeActions();
  const callOrder = [];
  let cleanupCalls = 0;
  let release;
  const hold = new Promise((res) => { release = res; });
  actions['bootstrap'] = async () => {
    callOrder.push('bootstrap');
    await hold;
    return true;
  };
  actions[LAST] = () => {
    cleanupCalls++;
    return true;
  };
  for (const name of ORDER) {
    if (name === 'bootstrap' || name === LAST) continue;
    const orig = actions[name];
    actions[name] = () => {
      callOrder.push(name);
      return orig();
    };
  }
  setTimeout(() => { controller.abort(); release(); }, 50);
  await assert.rejects(executeSteps(actions, () => {}, controller.signal));
  assert.ok(callOrder.includes('bootstrap'), 'bootstrap został uruchomiony przed przerwaniem');
  assert.ok(!callOrder.includes('restart'), 'kroki po przerwaniu nie zostały uruchomione');
  assert.equal(cleanupCalls, 1);
});

test('krok otrzymuje listę zaliczonych kroków, której mutacja nie wycieka do kolejnych kroków', async () => {
  const actions = makeActions();
  actions['bootstrap'] = (completed) => {
    try { completed.push('intruz-pb-068'); } catch { /* lista zamrożona – mutacja niemożliwa */ }
    return true;
  };
  actions['restart'] = (completed) => {
    assert.ok(!completed.includes('intruz-pb-068'), 'mutacja poprzedniego kroku wyciekła do restart');
    assert.deepEqual(completed, ['images', 'accounts', 'bootstrap']);
    return true;
  };
  const result = await executeSteps(actions, () => {});
  assert.deepEqual(result, ORDER);
});
