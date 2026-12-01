'use client';

import React, { useState, useEffect, useRef } from 'react';
import { AdminGameSession, GeolocationData } from '@/lib/types';

interface SessionsTableProps {
  sessions: AdminGameSession[];
  token: string;
  sortBy: 'created_at' | 'score' | 'detected';
  sortOrder: 'ASC' | 'DESC';
}

// Sortable header component
function SortableHeader({
  label,
  field,
  currentSort,
  currentOrder,
  onClick,
  className = '',
}: {
  label: string;
  field: 'created_at' | 'score' | 'detected';
  currentSort: string;
  currentOrder: string;
  onClick: () => void;
  className?: string;
}) {
  const isActive = currentSort === field;
  return (
    <th
      className={`px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider cursor-pointer bg-gray-50 dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-600 transition-colors select-none ${className}`}
      onClick={onClick}
    >
      <div className="flex items-center gap-1">
        {label}
        <div className="flex flex-col">
          <svg
            className={`w-3 h-3 ${isActive && currentOrder === 'ASC' ? 'text-orange-500' : 'text-gray-400'}`}
            fill="currentColor"
            viewBox="0 0 20 20"
          >
            <path d="M5 10l5-5 5 5H5z" />
          </svg>
          <svg
            className={`w-3 h-3 -mt-1 ${isActive && currentOrder === 'DESC' ? 'text-orange-500' : 'text-gray-400'}`}
            fill="currentColor"
            viewBox="0 0 20 20"
          >
            <path d="M15 10l-5 5-5-5h10z" />
          </svg>
        </div>
      </div>
    </th>
  );
}

export default function SessionsTable({ sessions, token, sortBy, sortOrder }: SessionsTableProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [geolocations, setGeolocations] = useState<Map<string, GeolocationData>>(new Map());
  const requestedIps = useRef(new Set<string>());
  const [clientSortBy, setClientSortBy] = useState<'created_at' | 'score' | 'detected'>(sortBy);
  const [clientSortOrder, setClientSortOrder] = useState<'ASC' | 'DESC'>(sortOrder);

  // Client-side sorting to avoid API calls
  const sortedSessions = [...sessions].sort((a, b) => {
    let aVal, bVal;

    if (clientSortBy === 'created_at') {
      aVal = new Date(a.created_at).getTime();
      bVal = new Date(b.created_at).getTime();
    } else if (clientSortBy === 'score') {
      aVal = a.score;
      bVal = b.score;
    } else {
      // detected
      aVal = a.detected ? 1 : 0;
      bVal = b.detected ? 1 : 0;
    }

    if (clientSortOrder === 'ASC') {
      return aVal > bVal ? 1 : -1;
    } else {
      return aVal < bVal ? 1 : -1;
    }
  });

  const handleClientSortChange = (field: 'created_at' | 'score' | 'detected') => {
    if (clientSortBy === field) {
      setClientSortOrder(clientSortOrder === 'DESC' ? 'ASC' : 'DESC');
    } else {
      setClientSortBy(field);
      setClientSortOrder('DESC');
    }
  };

  // Fetch geolocation data for visible sessions, asking for each IP only once
  useEffect(() => {
    const ipsToFetch = [
      ...new Set(
        sessions
          .map((s) => s.ip_address)
          .filter((ip) => ip && ip !== 'unknown' && !requestedIps.current.has(ip))
      ),
    ];

    if (ipsToFetch.length === 0) return;

    ipsToFetch.forEach((ip) => requestedIps.current.add(ip));
    // Failed lookups are retried the next time the sessions change
    const forgetRequest = () => ipsToFetch.forEach((ip) => requestedIps.current.delete(ip));

    const fetchGeolocations = async () => {
      try {
        // Use our server-side API to avoid mixed content issues
        const response = await fetch('/api/admin/geolocation', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ ips: ipsToFetch }),
        });

        if (!response.ok) {
          console.error('Geolocation API error:', response.status);
          forgetRequest();
          return;
        }

        const data = await response.json();
        if (data.success && data.geolocations) {
          setGeolocations((current) => {
            const merged = new Map(current);
            for (const [ip, geo] of Object.entries(data.geolocations)) {
              merged.set(ip, geo as GeolocationData);
            }
            return merged;
          });
        }
      } catch (err) {
        console.error('Geolocation fetch error:', err);
        forgetRequest();
      }
    };

    fetchGeolocations();
  }, [sessions, token]);

  const toggleExpand = (id: string) => {
    setExpandedId(expandedId === id ? null : id);
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString() + ' ' + date.toLocaleTimeString();
  };

  const getLocation = (ip: string): string => {
    const geo = geolocations.get(ip);
    if (geo) {
      return `${geo.city}, ${geo.country}`;
    }
    return ip || 'Unknown';
  };

  if (sessions.length === 0) {
    return (
      <div className="text-center py-12 bg-white dark:bg-gray-800 rounded-lg shadow">
        <p className="text-gray-600 dark:text-gray-400">No sessions found matching the filters.</p>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-gray-800 shadow rounded-lg">
      {/* Small screen warning */}
      <div className="lg:hidden bg-amber-50 dark:bg-amber-900/20 border-b border-amber-200 dark:border-amber-800 px-4 py-3 rounded-t-lg">
        <p className="text-sm text-amber-800 dark:text-amber-200">
          This table is best viewed on a wider screen.
        </p>
      </div>

      <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
        <thead className="sticky top-0 z-10">
          <tr>
            <SortableHeader
              label="Date"
              field="created_at"
              currentSort={clientSortBy}
              currentOrder={clientSortOrder}
              onClick={() => handleClientSortChange('created_at')}
              className="lg:rounded-tl-lg"
            />
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider bg-gray-50 dark:bg-gray-700">
              Question ID
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider bg-gray-50 dark:bg-gray-700">
              Position
            </th>
            <SortableHeader
              label="Score (/100)"
              field="score"
              currentSort={clientSortBy}
              currentOrder={clientSortOrder}
              onClick={() => handleClientSortChange('score')}
            />
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider bg-gray-50 dark:bg-gray-700">
              Detected
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider bg-gray-50 dark:bg-gray-700">
              Location
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider bg-gray-50 dark:bg-gray-700 w-32">
              Match
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider bg-gray-50 dark:bg-gray-700 w-16 lg:rounded-tr-lg"></th>
          </tr>
        </thead>
        <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
          {sortedSessions.map((session, index) => {
            const isLast = index === sortedSessions.length - 1;
            const isExpanded = expandedId === session.id;
            return (
              <React.Fragment key={session.id}>
                {/* Collapsed Row */}
                <tr
                  onClick={() => toggleExpand(session.id)}
                  className="cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                >
                  <td
                    className={`px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100 ${isLast && !isExpanded ? 'rounded-bl-lg' : ''}`}
                  >
                    {formatDate(session.created_at)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-xs font-mono text-gray-600 dark:text-gray-400">
                    {session.prompt_id}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                    {session.position_assigned}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-gray-900 dark:text-gray-100">
                    {session.score}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span
                      className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${
                        session.detected
                          ? 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300'
                          : 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300'
                      }`}
                    >
                      {session.detected ? 'Detected' : 'Undetected'}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600 dark:text-gray-400">
                    {getLocation(session.ip_address)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    {session.match_codes && session.match_codes.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {(() => {
                          // Sort matches: completed first, then pending, then expired
                          const matchData = session.match_codes.map((code, idx) => ({
                            code,
                            status: session.match_statuses[idx],
                          }));
                          matchData.sort((a, b) => {
                            const order = { completed: 0, pending: 1, expired: 2 };
                            return (
                              (order[a.status as keyof typeof order] ?? 3) -
                              (order[b.status as keyof typeof order] ?? 3)
                            );
                          });

                          return matchData.map(({ code, status }) => (
                            <a
                              key={code}
                              href={`/match/${code}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`inline-flex items-center px-2 py-1 text-xs font-mono rounded ${
                                status === 'completed'
                                  ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                                  : status === 'pending'
                                    ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400'
                                    : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400'
                              } hover:opacity-80`}
                              onClick={(e) => e.stopPropagation()}
                            >
                              {code.slice(-3)}
                            </a>
                          ));
                        })()}
                      </div>
                    ) : (
                      <span className="text-gray-400 dark:text-gray-600">—</span>
                    )}
                  </td>
                  <td
                    className={`px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400 ${isLast && !isExpanded ? 'rounded-br-lg' : ''}`}
                  >
                    <svg
                      className={`w-5 h-5 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M19 9l-7 7-7-7"
                      />
                    </svg>
                  </td>
                </tr>

                {/* Expanded Row */}
                {isExpanded && (
                  <tr>
                    <td
                      colSpan={8}
                      className={`px-6 py-6 bg-gray-50 dark:bg-gray-900 ${isLast ? 'rounded-b-lg' : ''}`}
                    >
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        {/* Left Column - Q&A */}
                        <div className="space-y-4">
                          <div>
                            <h4 className="font-bold text-gray-900 dark:text-white mb-2">
                              Scenario
                            </h4>
                            <p className="text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 p-3 rounded">
                              {session.prompt_scenario}
                            </p>
                          </div>

                          <div>
                            <h4 className="font-bold text-gray-900 dark:text-white mb-2">
                              User Response
                            </h4>
                            <p className="text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 p-3 rounded">
                              {session.user_response}
                            </p>
                            <p className="text-xs text-gray-500 dark:text-gray-500 mt-1">
                              {session.char_count} characters
                            </p>
                          </div>

                          <div>
                            <h4 className="font-bold text-gray-900 dark:text-white mb-2">
                              AI Feedback
                            </h4>
                            <p className="text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 p-3 rounded">
                              {session.feedback}
                            </p>
                          </div>

                          <div>
                            <h4 className="font-bold text-gray-900 dark:text-white mb-2">
                              AI Comparison Response
                            </h4>
                            <p className="text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 p-3 rounded">
                              {session.ai_comparison_response}
                            </p>
                          </div>
                        </div>

                        {/* Right Column - Details */}
                        <div className="space-y-4">
                          <div>
                            <h4 className="font-bold text-gray-900 dark:text-white mb-2">
                              Rubric Breakdown
                            </h4>
                            <div className="space-y-2">
                              <div>
                                <div className="flex justify-between text-sm mb-1">
                                  <span className="text-gray-700 dark:text-gray-300">
                                    Understanding
                                  </span>
                                  <span className="font-medium text-gray-900 dark:text-white">
                                    {session.rubric_understanding}/65
                                  </span>
                                </div>
                                <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                                  <div
                                    className="bg-orange-500 h-2 rounded-full"
                                    style={{
                                      width: `${(session.rubric_understanding / 65) * 100}%`,
                                    }}
                                  ></div>
                                </div>
                              </div>

                              <div>
                                <div className="flex justify-between text-sm mb-1">
                                  <span className="text-gray-700 dark:text-gray-300">
                                    Authenticity
                                  </span>
                                  <span className="font-medium text-gray-900 dark:text-white">
                                    {session.rubric_authenticity}/20
                                  </span>
                                </div>
                                <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                                  <div
                                    className="bg-orange-500 h-2 rounded-full"
                                    style={{
                                      width: `${(session.rubric_authenticity / 20) * 100}%`,
                                    }}
                                  ></div>
                                </div>
                              </div>

                              <div>
                                <div className="flex justify-between text-sm mb-1">
                                  <span className="text-gray-700 dark:text-gray-300">
                                    Execution
                                  </span>
                                  <span className="font-medium text-gray-900 dark:text-white">
                                    {session.rubric_execution}/15
                                  </span>
                                </div>
                                <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                                  <div
                                    className="bg-orange-500 h-2 rounded-full"
                                    style={{
                                      width: `${(session.rubric_execution / 15) * 100}%`,
                                    }}
                                  ></div>
                                </div>
                              </div>
                            </div>
                          </div>

                          <div>
                            <h4 className="font-bold text-gray-900 dark:text-white mb-2">
                              User Demographics
                            </h4>
                            <dl className="text-sm space-y-1">
                              <div className="flex justify-between">
                                <dt className="text-gray-600 dark:text-gray-400">
                                  Political Alignment:
                                </dt>
                                <dd className="text-gray-900 dark:text-white font-medium">
                                  {session.political_alignment || 'N/A'}
                                </dd>
                              </div>
                              <div className="flex justify-between">
                                <dt className="text-gray-600 dark:text-gray-400">Age Range:</dt>
                                <dd className="text-gray-900 dark:text-white font-medium">
                                  {session.age_range || 'N/A'}
                                </dd>
                              </div>
                              <div className="flex justify-between">
                                <dt className="text-gray-600 dark:text-gray-400">Country:</dt>
                                <dd className="text-gray-900 dark:text-white font-medium">
                                  {session.country || 'N/A'}
                                </dd>
                              </div>
                              <div className="flex justify-between">
                                <dt className="text-gray-600 dark:text-gray-400">
                                  User Total Games:
                                </dt>
                                <dd className="text-gray-900 dark:text-white font-medium">
                                  {session.user_total_games || 0}
                                </dd>
                              </div>
                            </dl>
                          </div>

                          <div>
                            <h4 className="font-bold text-gray-900 dark:text-white mb-2">
                              Technical Details
                            </h4>
                            <dl className="text-sm space-y-1">
                              <div className="flex justify-between">
                                <dt className="text-gray-600 dark:text-gray-400">IP Address:</dt>
                                <dd className="text-gray-900 dark:text-white font-mono text-xs">
                                  {session.ip_address || 'unknown'}
                                </dd>
                              </div>
                              <div className="flex justify-between">
                                <dt className="text-gray-600 dark:text-gray-400">Duration:</dt>
                                <dd className="text-gray-900 dark:text-white font-medium">
                                  {session.duration_seconds || 0}s
                                </dd>
                              </div>
                              <div>
                                <dt className="text-gray-600 dark:text-gray-400 mb-1">
                                  User Agent:
                                </dt>
                                <dd className="text-gray-900 dark:text-white text-xs break-all">
                                  {session.user_agent || 'N/A'}
                                </dd>
                              </div>
                            </dl>
                          </div>
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
