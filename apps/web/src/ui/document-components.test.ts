import { mount } from '@vue/test-utils';

import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types';

import DocumentStatusTimeline from './DocumentStatusTimeline.vue';
import DocumentVersionList from './DocumentVersionList.vue';

type DocumentVersion = components['schemas']['DocumentVersionV2'];
type ActivityItem = components['schemas']['ActivityItemV2'];

const versions: DocumentVersion[] = [
  {
    id: 'version-redacted',
    documentId: 'document-1',
    versionNo: 7,
    status: 'REVIEW_PENDING',
    title: '<img src=x onerror=alert(1)> 待审批版本',
    snapshotHash: 'private-hash-7',
    render: {
      status: 'FAILED',
      attemptNo: 2,
      file: {
        fileId: 'private-file-7',
        resourceType: 'DOCUMENT',
        purpose: 'RENDERED_OUTPUT',
        status: 'AVAILABLE',
        statusHref: '/private/status/7',
        downloadIntentHref: '/private/download/7',
        authorizationMode: 'LIVE_RESOURCE_RESOLVER',
      },
      failureCode: 'RENDER_FAILED',
    },
    reviewOutcome: null,
    createdAt: '2026-12-10T09:30:00Z',
    createdBy: { visibility: 'REDACTED', id: null, label: null },
  },
  {
    id: 'version-visible',
    documentId: 'document-1',
    versionNo: 6,
    status: 'VOIDED',
    title: '已作废版本',
    snapshotHash: 'private-hash-6',
    render: {
      status: 'SUCCEEDED',
      attemptNo: 1,
      file: null,
      failureCode: null,
    },
    reviewOutcome: 'REJECTED',
    createdAt: '2026-12-10T08:00:00Z',
    createdBy: { visibility: 'VISIBLE', id: 'private-actor-version', label: '版本创建人' },
  },
];

const activities: ActivityItem[] = [
  {
    id: 'activity-earlier',
    action: '先发生的活动',
    actor: { visibility: 'VISIBLE', id: 'private-actor-activity', label: '可见操作人' },
    reason: null,
    note: '保留服务端顺序',
    occurredAt: '2026-12-10T09:00:00Z',
    requestId: 'private-request-earlier',
  },
  {
    id: 'activity-later',
    action: '<svg onload=alert(2)>后发生的活动',
    actor: { visibility: 'REDACTED', id: null, label: null },
    reason: '<b>纯文本原因</b>',
    note: null,
    occurredAt: '2026-12-10T12:00:00Z',
    requestId: 'private-request-later',
  },
  {
    id: 'activity-middle',
    action: '中间时刻活动',
    actor: { visibility: 'VISIBLE', id: 'private-actor-middle', label: '中间操作人' },
    reason: null,
    note: '输入顺序晚于12时活动',
    occurredAt: '2026-12-10T10:00:00Z',
    requestId: 'private-request-middle',
  },
];

describe('DocumentVersionList', () => {
  it('projects each historical version status, title and time without exposing hidden or file data', () => {
    const wrapper = mount(DocumentVersionList, { props: { versions } });
    const rows = wrapper.findAll('ol > li');

    expect(rows).toHaveLength(2);
    expect(rows[0]!.text()).toContain('版本 7');
    expect(rows[0]!.text()).toContain('REVIEW_PENDING');
    expect(rows[0]!.text()).toContain('渲染状态：FAILED');
    expect(rows[0]!.text()).toContain('待审批版本');
    expect(rows[0]!.get('time').attributes('datetime')).toBe('2026-12-10T09:30:00Z');
    expect(rows[0]!.text()).toContain('不可见的操作人');

    expect(rows[1]!.text()).toContain('版本 6');
    expect(rows[1]!.text()).toContain('VOIDED');
    expect(rows[1]!.text()).toContain('已作废版本');
    expect(rows[1]!.get('time').attributes('datetime')).toBe('2026-12-10T08:00:00Z');
    expect(rows[1]!.text()).toContain('版本创建人');

    expect(wrapper.find('img, svg, b').exists()).toBe(false);
    expect(wrapper.find('a').exists()).toBe(false);
    for (const secret of [
      'version-redacted', 'version-visible', 'document-1', 'private-hash-7', 'private-hash-6',
      'private-file-7', '/private/status/7', '/private/download/7', 'private-actor-version',
    ]) {
      expect(wrapper.html()).not.toContain(secret);
    }
  });

  it('shows an explicit empty state when there are no historical versions', () => {
    const wrapper = mount(DocumentVersionList, { props: { versions: [] } });

    expect(wrapper.text()).toContain('暂无历史版本');
    expect(wrapper.find('ol').exists()).toBe(false);
  });
});

describe('DocumentStatusTimeline', () => {
  it('keeps the supplied non-chronological order and renders activity fields as redacted plain text', () => {
    const wrapper = mount(DocumentStatusTimeline, { props: { activities } });
    const rows = wrapper.findAll('ol > li');

    expect(rows).toHaveLength(3);
    expect(rows[0]!.get('h3').text()).toBe('先发生的活动');
    expect(rows[0]!.text()).toContain('可见操作人');
    expect(rows[0]!.text()).toContain('保留服务端顺序');
    expect(rows[0]!.get('time').attributes('datetime')).toBe('2026-12-10T09:00:00Z');

    expect(rows[1]!.get('h3').text()).toContain('<svg onload=alert(2)>后发生的活动');
    expect(rows[1]!.text()).toContain('不可见的操作人');
    expect(rows[1]!.text()).toContain('<b>纯文本原因</b>');
    expect(rows[1]!.get('time').attributes('datetime')).toBe('2026-12-10T12:00:00Z');

    expect(rows[2]!.get('h3').text()).toBe('中间时刻活动');
    expect(rows[2]!.text()).toContain('中间操作人');
    expect(rows[2]!.text()).toContain('输入顺序晚于12时活动');
    expect(rows[2]!.get('time').attributes('datetime')).toBe('2026-12-10T10:00:00Z');

    expect(wrapper.find('img, svg, b').exists()).toBe(false);
    expect(wrapper.find('a').exists()).toBe(false);
    for (const secret of [
      'activity-later', 'activity-earlier', 'activity-middle', 'private-actor-activity',
      'private-actor-middle', 'private-request-later', 'private-request-earlier', 'private-request-middle',
    ]) {
      expect(wrapper.html()).not.toContain(secret);
    }
  });

  it('shows an explicit empty state when there are no activities', () => {
    const wrapper = mount(DocumentStatusTimeline, { props: { activities: [] } });

    expect(wrapper.text()).toContain('暂无活动记录');
    expect(wrapper.find('ol').exists()).toBe(false);
  });
});
