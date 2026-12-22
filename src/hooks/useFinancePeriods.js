import { useEffect, useState } from 'react';
import api from '../services/api.js';

export function useFinancePeriods() {
  const [classes, setClasses] = useState([]);
  const [arms, setArms] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [terms, setTerms] = useState([]);
  const [sessionId, setSessionId] = useState('');
  const [termId, setTermId] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    api
      .get('/classes')
      .then((res) => {
        const cls = res.data.classes || [];
        const armList = res.data.arms || [];
        const sess = res.data.sessions || [];
        const trms = res.data.terms || [];
        setClasses(cls);
        setArms(armList);
        setSessions(sess);
        setTerms(trms);

        const curSess = sess.find((s) => s.isCurrent) || sess[0];
        const sessTerms = curSess
          ? trms.filter((t) => String(t.sessionId?._id || t.sessionId) === String(curSess._id))
          : trms;
        const curTerm = sessTerms.find((t) => t.isCurrent) || trms.find((t) => t.isCurrent) || sessTerms[0] || trms[0];

        if (curSess) setSessionId(String(curSess._id));
        if (curTerm) setTermId(String(curTerm._id));
      })
      .finally(() => setReady(true));
  }, []);

  return {
    classes,
    arms,
    sessions,
    terms,
    sessionId,
    setSessionId,
    termId,
    setTermId,
    ready,
  };
}
