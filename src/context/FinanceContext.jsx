import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import api from '../services/api.js';
import { useAuth } from './AuthContext.jsx';

const FinanceContext = createContext(null);

export function FinanceProvider({ children }) {
  const { user } = useAuth();
  const [classes, setClasses] = useState([]);
  const [arms, setArms] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [terms, setTerms] = useState([]);
  const [students, setStudents] = useState([]);
  const [sessionId, setSessionIdState] = useState('');
  const [termId, setTermIdState] = useState('');
  const [ready, setReady] = useState(false);
  const [metaLoading, setMetaLoading] = useState(false);
  const [metaError, setMetaError] = useState('');
  const [dataVersion, setDataVersion] = useState(0);

  const cacheRef = useRef(new Map());
  const inflightRef = useRef(0);

  const loadMetadata = useCallback(
    async ({ silent = false } = {}) => {
      if (!user || user.role !== 'admin') return;
      const reqId = ++inflightRef.current;
      if (!silent) setMetaLoading(true);
      setMetaError('');
      try {
        const [clsRes, stuRes] = await Promise.all([
          api.get('/classes'),
          api.get('/students?status=active'),
        ]);
        if (reqId !== inflightRef.current) return;

        const cls = clsRes.data?.classes || [];
        const armList = clsRes.data?.arms || [];
        const sess = clsRes.data?.sessions || [];
        const trms = clsRes.data?.terms || [];
        const stus = stuRes.data || [];

        setClasses(cls);
        setArms(armList);
        setSessions(sess);
        setTerms(trms);
        setStudents(stus);

        // Preserve existing valid selection; otherwise default to current session & current term
        setSessionIdState((prevSess) => {
          const validPrev = prevSess && sess.some((s) => String(s._id) === String(prevSess));
          if (validPrev) return prevSess;
          const curSess = sess.find((s) => s.isCurrent) || sess[0];
          return curSess ? String(curSess._id) : '';
        });

        setTermIdState((prevTerm) => {
          const validPrev = prevTerm && trms.some((t) => String(t._id) === String(prevTerm));
          if (validPrev) return prevTerm;
          const curSess = sess.find((s) => s.isCurrent) || sess[0];
          const sessTerms = curSess
            ? trms.filter((t) => String(t.sessionId?._id || t.sessionId) === String(curSess._id))
            : trms;
          const curTerm =
            sessTerms.find((t) => t.isCurrent) ||
            trms.find((t) => t.isCurrent) ||
            sessTerms[0] ||
            trms[0];
          return curTerm ? String(curTerm._id) : '';
        });

        setReady(true);
      } catch (e) {
        if (reqId !== inflightRef.current) return;
        setMetaError(e.response?.data?.error || 'Unable to sync school periods and classes.');
        setReady(true);
      } finally {
        if (reqId === inflightRef.current) {
          setMetaLoading(false);
        }
      }
    },
    [user]
  );

  useEffect(() => {
    if (user?.role === 'admin') {
      loadMetadata({ silent: ready });
    } else {
      cacheRef.current.clear();
      setClasses([]);
      setArms([]);
      setSessions([]);
      setTerms([]);
      setStudents([]);
      setSessionIdState('');
      setTermIdState('');
      setReady(false);
    }
  }, [user?.role, user?._id]);

  const setSessionId = useCallback(
    (nextSessionId) => {
      setSessionIdState(String(nextSessionId || ''));
      if (!nextSessionId) return;
      const sessTerms = terms.filter(
        (t) => String(t.sessionId?._id || t.sessionId) === String(nextSessionId)
      );
      if (sessTerms.length > 0) {
        const cur = sessTerms.find((t) => t.isCurrent) || sessTerms[0];
        setTermIdState(String(cur._id));
      }
    },
    [terms]
  );

  const setTermId = useCallback((nextTermId) => {
    setTermIdState(String(nextTermId || ''));
  }, []);

  const resetPeriodToDefault = useCallback(() => {
    const curSess = sessions.find((s) => s.isCurrent) || sessions[0];
    const nextSessId = curSess ? String(curSess._id) : '';
    setSessionIdState(nextSessId);
    const sessTerms = nextSessId
      ? terms.filter((t) => String(t.sessionId?._id || t.sessionId) === nextSessId)
      : terms;
    const curTerm =
      sessTerms.find((t) => t.isCurrent) ||
      terms.find((t) => t.isCurrent) ||
      sessTerms[0] ||
      terms[0];
    setTermIdState(curTerm ? String(curTerm._id) : '');
  }, [sessions, terms]);

  const getCached = useCallback((key) => {
    return cacheRef.current.get(key);
  }, []);

  const setCached = useCallback((key, value) => {
    cacheRef.current.set(key, value);
  }, []);

  const invalidateFinance = useCallback(
    ({ refreshMeta = false } = {}) => {
      cacheRef.current.clear();
      setDataVersion((v) => v + 1);
      if (refreshMeta) {
        loadMetadata({ silent: true });
      }
    },
    [loadMetadata]
  );

  return (
    <FinanceContext.Provider
      value={{
        classes,
        arms,
        sessions,
        terms,
        students,
        sessionId,
        setSessionId,
        termId,
        setTermId,
        resetPeriodToDefault,
        ready,
        metaLoading,
        metaError,
        dataVersion,
        getCached,
        setCached,
        invalidateFinance,
        reloadMetadata: () => loadMetadata({ silent: false }),
      }}
    >
      {children}
    </FinanceContext.Provider>
  );
}

export function useFinance() {
  const ctx = useContext(FinanceContext);
  if (!ctx) {
    throw new Error('useFinance must be used inside FinanceProvider');
  }
  return ctx;
}
