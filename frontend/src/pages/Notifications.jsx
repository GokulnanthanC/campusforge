import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import * as notificationService from '@/api/notificationService';
import { getApiError } from '@/api/errors';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import Spinner from '@/components/ui/Spinner';
import { emitNotificationsUpdated } from '@/components/NotificationBell';
import {
  NOTIFICATION_TYPES,
  NOTIFICATION_TYPE_META,
  formatNotificationTime,
  getNotificationLink,
} from '@/utils/projects';

const PAGE_SIZE = 12;

/**
 * Notifications page (/notifications): full inbox with read/unread
 * indicators, status/type filters, mark-as-read, mark-all-as-read, and delete.
 */
const Notifications = () => {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [typeFilter, setTypeFilter] = useState('');
  const [page, setPage] = useState(1);

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);

  const queryParams = useMemo(
    () => ({
      unreadOnly: unreadOnly ? 'true' : undefined,
      type: typeFilter || undefined,
      page,
      limit: PAGE_SIZE,
    }),
    [unreadOnly, typeFilter, page]
  );

  const reqCounter = useRef(0);

  const loadNotifications = useCallback(async (params) => {
    const id = ++reqCounter.current;
    setLoading(true);
    setError(null);
    try {
      const data = await notificationService.getNotifications(params);
      if (reqCounter.current !== id) return;
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount ?? 0);
      setPagination(data.pagination || null);
    } catch (err) {
      if (reqCounter.current !== id) return;
      setError(getApiError(err).message);
      setNotifications([]);
      setPagination(null);
    } finally {
      if (reqCounter.current === id) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications(queryParams);
  }, [queryParams, loadNotifications]);

  const handleMarkRead = async (item) => {
    setBusyId(item._id);
    setActionError(null);
    try {
      const res = await notificationService.markAsRead(item._id);
      setUnreadCount(res.unreadCount ?? Math.max(0, unreadCount - 1));
      emitNotificationsUpdated();
      await loadNotifications(queryParams);
    } catch (err) {
      setActionError(getApiError(err).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    setActionError(null);
    try {
      await notificationService.markAllAsRead();
      setUnreadCount(0);
      emitNotificationsUpdated();
      await loadNotifications(queryParams);
    } catch (err) {
      setActionError(getApiError(err).message);
    } finally {
      setMarkingAll(false);
    }
  };

  const handleDelete = async (item) => {
    setBusyId(item._id);
    setActionError(null);
    try {
      const res = await notificationService.deleteNotification(item._id);
      setUnreadCount(res.unreadCount ?? unreadCount);
      emitNotificationsUpdated();
      await loadNotifications(queryParams);
    } catch (err) {
      setActionError(getApiError(err).message);
    } finally {
      setBusyId(null);
    }
  };

  const hasFilters = unreadOnly || typeFilter !== '';

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">
            Notifications
          </h1>
          <p className="mt-1 text-sm text-ink-600">
            {unreadCount > 0
              ? `You have ${unreadCount} unread ${unreadCount === 1 ? 'notification' : 'notifications'}.`
              : 'You are caught up on all notifications.'}
          </p>
        </div>

        {unreadCount > 0 && (
          <Button
            type="button"
            variant="secondary"
            loading={markingAll}
            onClick={handleMarkAllRead}
          >
            {markingAll ? 'Marking…' : 'Mark all as read'}
          </Button>
        )}
      </div>

      <Alert type="error" message={actionError} onDismiss={() => setActionError(null)} />

      <Card>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="notifications-view" className="cf-label">
              Show
            </label>
            <select
              id="notifications-view"
              className="cf-input"
              value={unreadOnly ? 'unread' : 'all'}
              onChange={(event) => {
                setUnreadOnly(event.target.value === 'unread');
                setPage(1);
              }}
            >
              <option value="all">All notifications</option>
              <option value="unread">Unread only</option>
            </select>
          </div>

          <div>
            <label htmlFor="notifications-type" className="cf-label">
              Event type
            </label>
            <select
              id="notifications-type"
              className="cf-input"
              value={typeFilter}
              onChange={(event) => {
                setTypeFilter(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All types</option>
              {NOTIFICATION_TYPES.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Card>

      {error ? (
        <div className="space-y-4">
          <Alert type="error" message={error} />
          <div className="text-center">
            <Button type="button" onClick={() => loadNotifications(queryParams)}>
              Retry
            </Button>
          </div>
        </div>
      ) : loading ? (
        <Spinner label="Loading notifications…" />
      ) : notifications.length === 0 ? (
        <EmptyState
          title={hasFilters ? 'No matching notifications' : 'No notifications yet'}
          message={
            hasFilters
              ? 'Try clearing your unread or event type filters.'
              : 'Updates about join requests, task assignments, and task status changes will appear here.'
          }
          action={
            hasFilters ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setUnreadOnly(false);
                  setTypeFilter('');
                  setPage(1);
                }}
              >
                Show all notifications
              </Button>
            ) : (
              <Link to="/projects" className="cf-btn-primary">
                Explore projects
              </Link>
            )
          }
        />
      ) : (
        <>
          <ul className="space-y-3" aria-label="Notifications list">
            {notifications.map((item) => {
              const typeMeta =
                NOTIFICATION_TYPE_META[item.type] || NOTIFICATION_TYPE_META.general;
              const targetHref = getNotificationLink(item);
              const projectTitle =
                typeof item.relatedProject === 'object' ? item.relatedProject?.title : null;
              const isBusy = busyId === item._id;

              return (
                <li key={item._id}>
                  <article
                    className={`cf-card p-4 sm:p-5 transition-colors ${
                      item.isRead
                        ? 'bg-white'
                        : 'border-brand-200 bg-brand-50/40'
                    }`}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <span
                          className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                            item.isRead ? 'bg-ink-200' : 'bg-brand-600'
                          }`}
                          aria-label={item.isRead ? 'Read' : 'Unread'}
                        />

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${typeMeta.className}`}
                            >
                              {typeMeta.label}
                            </span>
                            {!item.isRead ? (
                              <span className="inline-flex items-center rounded-full bg-brand-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                                Unread
                              </span>
                            ) : (
                              <span className="text-xs font-medium text-ink-400">Read</span>
                            )}
                            <span className="text-xs text-ink-500">
                              {formatNotificationTime(item.createdAt)}
                            </span>
                          </div>

                          <h2 className="text-sm font-semibold text-ink-900 sm:text-base">
                            {item.title}
                          </h2>
                          <p className="text-sm text-ink-700">{item.message}</p>
                          {projectTitle && (
                            <p className="text-xs text-ink-500">
                              Project: <span className="font-medium text-ink-700">{projectTitle}</span>
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {targetHref !== '/notifications' && (
                          <Link
                            to={targetHref}
                            onClick={() => {
                              if (!item.isRead) handleMarkRead(item);
                            }}
                            className="cf-btn-secondary !px-3 !py-1.5 !text-xs"
                          >
                            {typeMeta.cta}
                          </Link>
                        )}
                        {!item.isRead && (
                          <Button
                            type="button"
                            variant="primary"
                            className="!px-3 !py-1.5 !text-xs"
                            loading={isBusy}
                            onClick={() => handleMarkRead(item)}
                          >
                            Mark as read
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          className="!px-3 !py-1.5 !text-xs text-red-600 hover:bg-red-50 hover:text-red-700"
                          disabled={isBusy}
                          onClick={() => handleDelete(item)}
                        >
                          Delete
                        </Button>
                      </div>
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>

          {pagination && pagination.totalPages > 1 && (
            <nav
              className="flex items-center justify-between gap-3"
              aria-label="Notifications pagination"
            >
              <Button
                type="button"
                variant="secondary"
                disabled={!pagination.hasPrevPage || loading}
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
              >
                Previous
              </Button>
              <p className="text-sm text-ink-600" aria-live="polite">
                Page {pagination.page} of {pagination.totalPages} · {pagination.total}{' '}
                {pagination.total === 1 ? 'notification' : 'notifications'}
              </p>
              <Button
                type="button"
                variant="secondary"
                disabled={!pagination.hasNextPage || loading}
                onClick={() => setPage((prev) => prev + 1)}
              >
                Next
              </Button>
            </nav>
          )}
        </>
      )}
    </div>
  );
};

export default Notifications;
