import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
} from "react";
import {
  TOAST_NOTIFICATION_INITIAL_STATE,
  toastNotificationReducer,
} from "@/context/toastNotification/toastNotificationReducer";
import { AnimatePresence, motion } from "framer-motion";
import { toastNotificationAction } from "@/context/toastNotification/toastNotificationAction";
import {
  Dispatch,
  ToastNotificationState,
} from "@/types/toastNotificationTypes";
import ToastNotificationCard from "@/ui/ToastNotificationCard";
import { getNewUuid } from "@/utils/getNewUuid";
import { STORAGE_INVALIDATED_EVENT } from "@/utils/localStorage";

export const ToastNotificationContext = createContext<
  | {
      state: ToastNotificationState;
      dispatch: Dispatch;
    }
  | undefined
>(undefined);

export function ToastNotificationProvider({ children }) {
  const [state, dispatch] = useReducer(
    toastNotificationReducer,
    TOAST_NOTIFICATION_INITIAL_STATE,
  );

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleStorageInvalidated = () => {
      notify(
        dispatch,
        toastNotificationAction.WARNING,
        "Your previous local draft was reset due to an application update.",
      );
    };

    window.addEventListener(
      STORAGE_INVALIDATED_EVENT,
      handleStorageInvalidated,
    );
    return () => {
      window.removeEventListener(
        STORAGE_INVALIDATED_EVENT,
        handleStorageInvalidated,
      );
    };
  }, [dispatch]);

  const showNotifications = useCallback(
    () => (
      <AnimatePresence mode="popLayout">
        {state.notifications.map(
          (notification) =>
            notification?.active && (
              <motion.div
                key={notification.id}
                layout
                initial={{ opacity: 0, scale: 0.8, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.8, transition: { duration: 0.2 } }}
              >
                <ToastNotificationCard
                  type={notification?.type}
                  message={notification?.message}
                />
              </motion.div>
            ),
        )}
      </AnimatePresence>
    ),
    [state.notifications],
  );

  const value = useMemo(() => ({ state, dispatch }), [state]);

  const hasNotifications = state.notifications.length > 0;

  return (
    <ToastNotificationContext.Provider value={value}>
      <div
        className={`w-full h-fit fixed left-0 top-0${hasNotifications ? ` pt-10` : ""} flex flex-col justify-center items-center gap-3 z-50`}
      >
        {showNotifications()}
      </div>
      {children}
    </ToastNotificationContext.Provider>
  );
}

const deleteNotifcation = (dispatch, id) => {
  dispatch({
    type: toastNotificationAction.DELETE,
    payload: { id },
  });
};

export const closeNotification = (dispatch, id) => {
  dispatch({
    type: toastNotificationAction.INACTIVE,
    payload: { id },
  });
  setTimeout(() => {
    deleteNotifcation(dispatch, id);
  }, 1000);
};

const notify = (dispatch, type, message) => {
  const notificationId = getNewUuid();
  dispatch({
    type: toastNotificationAction.ADD,
    payload: {
      notification: {
        id: notificationId,
        type: type,
        message: message,
        active: true,
      },
    },
  });
  setTimeout(() => {
    closeNotification(dispatch, notificationId);
  }, 6000);
  return notificationId;
};

export function useToastNotification() {
  const context = useContext(ToastNotificationContext);

  if (context === undefined) {
    throw new Error(
      "useNotification must be used within ToastNotificationContext",
    );
  }

  const { dispatch } = context;

  const notifyCallback = useCallback(
    (type, message) => notify(dispatch, type, message),
    [dispatch],
  );

  const closeNotificationCallback = useCallback(
    (id) => closeNotification(dispatch, id),
    [dispatch],
  );

  return useMemo(
    () => ({
      ...context,
      notify: notifyCallback,
      closeNotification: closeNotificationCallback,
    }),
    [context, notifyCallback, closeNotificationCallback],
  );
}
