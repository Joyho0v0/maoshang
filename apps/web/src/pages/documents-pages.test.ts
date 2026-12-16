import { mount } from '@vue/test-utils';
import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types';

import DocumentDetailPage from './DocumentDetailPage.vue';

type Document = components['schemas']['DocumentV2'];
type Version = components['schemas']['DocumentVersionV2'];
type Activity = components['schemas']['ActivityItemV2'];

const document: Document = {
  id: 'doc-1', organizationId: 'org-1', orderId: 'order-1', documentType: 'PI', status: 'ISSUED',
  number: 'PI-001', title: '当前摘要标题', owner: null,
  currentVersion: {
    id: 'version-current', documentId: 'doc-1', versionNo: 9, status: 'APPROVED', title: '当前签发版本',
    snapshotHash: 'private-hash', render: { status: 'SUCCEEDED', attemptNo: 1, file: null, failureCode: null },
    reviewOutcome: 'APPROVED', createdAt: '2026-12-10T10:00:00Z', createdBy: { visibility: 'REDACTED', id: null, label: null },
  },
  render: { status: 'FAILED', attemptNo: 2, file: null, failureCode: 'RENDER_FAILED' },
  relations: [], capabilities: [], allowedTransitions: [],
  audit: {
    createdBy: { visibility: 'REDACTED', id: null, label: null }, createdAt: '2026-12-10T09:00:00Z',
    updatedBy: { visibility: 'VISIBLE', id: 'actor-updater', label: '更新人' }, updatedAt: '2026-12-10T10:00:00Z',
  },
  version: 4,
};
const versions: Version[] = [
  document.currentVersion,
  {
    ...document.currentVersion,
    id: 'version-old', versionNo: 3, status: 'VOIDED', title: '历史归档标题',
    render: { status: 'FAILED', attemptNo: 1, file: null, failureCode: 'RENDER_FAILED' },
    reviewOutcome: 'REJECTED', createdAt: '2026-12-09T10:00:00Z',
  },
];
const activities: Activity[] = [{
  id: 'activity-1', action: '独立活动动作', actor: { visibility: 'VISIBLE', id: 'actor-1', label: '林女士' },
  reason: null, note: '活动备注内容', occurredAt: '2026-12-10T10:00:00Z', requestId: 'private-request',
}];

describe('DocumentDetailPage', () => {
  it('renders distinct summary and ordered version fields, keeping lifecycle separate from rendering', () => {
    const wrapper = mount(DocumentDetailPage, { props: { state: 'ready', document, versions, activities } });
    const summary = wrapper.get('[data-testid="document-summary"]');
    const versionList = wrapper.get('[aria-labelledby="document-version-list-heading"]');

    expect(wrapper.get('h1').text()).toBe('当前摘要标题');
    expect(summary.findAll('dl div').map((row) => row.text())).toContain('文档状态ISSUED');
    expect(summary.findAll('dl div').map((row) => row.text())).toContain('渲染状态FAILED');
    expect(versionList.text()).toContain('当前签发版本');
    expect(versionList.text()).toContain('APPROVED');
    expect(versionList.text()).toContain('渲染状态：SUCCEEDED');
    expect(versionList.text()).toContain('历史归档标题');
    expect(versionList.text()).toContain('VOIDED');
    expect(versionList.text()).toContain('渲染状态：FAILED');
    expect(versionList.findAll('ol > li').map((row) => row.text())).toEqual([
      expect.stringContaining('当前签发版本'), expect.stringContaining('历史归档标题'),
    ]);
    expect(wrapper.get('[aria-labelledby="document-status-timeline-heading"]').text()).toContain('独立活动动作');
  });

  it.each([
    ['forbidden', '无权查看此文档'],
    ['empty', '找不到文档'],
    ['error', '文档读取失败'],
  ] as const)('clears prior details when ready changes to %s while retaining the old props', async (state, heading) => {
    const wrapper = mount(DocumentDetailPage, { props: { state: 'ready', document, versions, activities } });
    await wrapper.setProps({ state });

    expect(wrapper.text()).toContain(heading);
    expect(wrapper.text()).not.toContain('当前摘要标题');
    expect(wrapper.text()).not.toContain('当前签发版本');
    expect(wrapper.text()).not.toContain('历史归档标题');
    expect(wrapper.text()).not.toContain('独立活动动作');
    expect(wrapper.text()).not.toContain('活动备注内容');
  });

  it('leaves empty collections to the signed components', () => {
    const wrapper = mount(DocumentDetailPage, { props: { state: 'ready', document, versions: [], activities: [] } });

    expect(wrapper.text()).toContain('暂无历史版本');
    expect(wrapper.text()).toContain('暂无活动记录');
  });

  it('preserves long unbroken titles and activity text in their own sections', () => {
    const longDocumentTitle = 'D'.repeat(51);
    const longVersionTitle = 'V'.repeat(54);
    const longActivityAction = 'A'.repeat(60);
    const wrapper = mount(DocumentDetailPage, {
      props: {
        state: 'ready',
        document: { ...document, title: longDocumentTitle },
        versions: [{ ...versions[0]!, title: longVersionTitle }],
        activities: [{ ...activities[0]!, action: longActivityAction }],
      },
    });

    expect(wrapper.get('h1').text()).toBe(longDocumentTitle);
    expect(wrapper.get('[aria-labelledby="document-version-list-heading"] h3').text()).toContain(longVersionTitle);
    expect(wrapper.get('[aria-labelledby="document-status-timeline-heading"] h3').text()).toBe(longActivityAction);
  });
});
