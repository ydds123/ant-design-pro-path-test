import type { ColumnsType } from 'antd/es/table';
import { Button, Input, Modal, Space, Table, Tabs } from 'antd';
import type { Key } from 'react';
import { useEffect, useMemo, useState } from 'react';
import {
  deptDirectory,
  postDirectory,
  roleDirectory,
  userDirectory,
} from '../constants';
import { normalizePushTarget } from '../helpers';
import type { PushTarget } from '../data.d';

type PushTabKey = 'user' | 'post' | 'dept' | 'role';

interface UserDirectoryItem {
  personId: string;
  personName: string;
  jobNum: string;
  deptName: string;
  postName: string;
}

interface PostDirectoryItem {
  postId: string;
  postName: string;
  postCode: string;
}

interface DeptDirectoryItem {
  deptId: string;
  deptName: string;
  deptCategory: string;
}

interface RoleDirectoryItem {
  roleId: string;
  roleName: string;
}

interface PushTargetSelectorModalProps {
  open: boolean;
  title: string;
  value?: Partial<PushTarget>;
  onOk: (value: PushTarget) => void;
  onCancel: () => void;
}

const emptyKeywords: Record<PushTabKey, string> = {
  user: '',
  post: '',
  dept: '',
  role: '',
};

const includesKeyword = (values: Array<string | undefined>, keyword: string) => {
  const text = keyword.trim();
  if (!text) return true;
  return values.some((value) => value?.includes(text));
};

const PushTargetSelectorModal = ({
  open,
  title,
  value,
  onOk,
  onCancel,
}: PushTargetSelectorModalProps) => {
  const [draft, setDraft] = useState<PushTarget>(normalizePushTarget(value));
  const [keywords, setKeywords] = useState<Record<PushTabKey, string>>(emptyKeywords);

  useEffect(() => {
    if (!open) return;
    setDraft(normalizePushTarget(value));
    setKeywords(emptyKeywords);
  }, [open, value]);

  const userColumns = useMemo<ColumnsType<UserDirectoryItem>>(
    () => [
      { title: '工号', dataIndex: 'jobNum', width: 120 },
      { title: '姓名', dataIndex: 'personName', width: 120 },
      { title: '部门', dataIndex: 'deptName', width: 140 },
      { title: '岗位', dataIndex: 'postName', width: 140 },
    ],
    [],
  );

  const postColumns = useMemo<ColumnsType<PostDirectoryItem>>(
    () => [
      { title: '岗位名称', dataIndex: 'postName', width: 180 },
      { title: '岗位编码', dataIndex: 'postCode', width: 180 },
    ],
    [],
  );

  const deptColumns = useMemo<ColumnsType<DeptDirectoryItem>>(
    () => [
      { title: '部门名称', dataIndex: 'deptName', width: 220 },
      { title: '类别编码', dataIndex: 'deptCategory', width: 180 },
    ],
    [],
  );

  const roleColumns = useMemo<ColumnsType<RoleDirectoryItem>>(
    () => [{ title: '角色名称', dataIndex: 'roleName', width: 220 }],
    [],
  );

  const filteredUsers = useMemo(
    () =>
      userDirectory.filter((item) =>
        includesKeyword(
          [item.personName, item.jobNum, item.deptName, item.postName],
          keywords.user,
        ),
      ),
    [keywords.user],
  );

  const filteredPosts = useMemo(
    () =>
      postDirectory.filter((item) =>
        includesKeyword([item.postName, item.postCode], keywords.post),
      ),
    [keywords.post],
  );

  const filteredDepts = useMemo(
    () =>
      deptDirectory.filter((item) =>
        includesKeyword([item.deptName, item.deptCategory], keywords.dept),
      ),
    [keywords.dept],
  );

  const filteredRoles = useMemo(
    () =>
      roleDirectory.filter((item) =>
        includesKeyword([item.roleName], keywords.role),
      ),
    [keywords.role],
  );

  const updateKeys = (field: keyof PushTarget, keys: Key[]) => {
    setDraft((prev) => ({ ...prev, [field]: keys.map(String) }));
  };

  const renderToolbar = (tab: PushTabKey, placeholder: string) => (
    <Space style={{ marginBottom: 12 }}>
      <Input
        allowClear
        placeholder={placeholder}
        style={{ width: 240 }}
        value={keywords[tab]}
        onChange={(e) =>
          setKeywords((prev) => ({
            ...prev,
            [tab]: e.target.value,
          }))
        }
      />
      <Button onClick={() => setKeywords((prev) => ({ ...prev, [tab]: '' }))}>
        重置
      </Button>
    </Space>
  );

  return (
    <Modal
      title={title}
      open={open}
      onOk={() => onOk(draft)}
      onCancel={onCancel}
      width={920}
      destroyOnHidden
    >
      <Tabs
        type="card"
        items={[
          {
            key: 'user',
            label: '人员',
            children: (
              <>
                {renderToolbar('user', '请输入姓名/工号/部门/岗位')}
                <Table<UserDirectoryItem>
                  bordered
                  size="small"
                  rowKey="personId"
                  columns={userColumns}
                  dataSource={filteredUsers}
                  pagination={{ pageSize: 6, showSizeChanger: false }}
                  rowSelection={{
                    preserveSelectedRowKeys: true,
                    selectedRowKeys: draft.userIds,
                    onChange: (keys) => updateKeys('userIds', keys),
                  }}
                />
              </>
            ),
          },
          {
            key: 'post',
            label: '岗位',
            children: (
              <>
                {renderToolbar('post', '请输入岗位名称/岗位编码')}
                <Table<PostDirectoryItem>
                  bordered
                  size="small"
                  rowKey="postId"
                  columns={postColumns}
                  dataSource={filteredPosts}
                  pagination={{ pageSize: 6, showSizeChanger: false }}
                  rowSelection={{
                    preserveSelectedRowKeys: true,
                    selectedRowKeys: draft.postIds,
                    onChange: (keys) => updateKeys('postIds', keys),
                  }}
                />
              </>
            ),
          },
          {
            key: 'dept',
            label: '部门',
            children: (
              <>
                {renderToolbar('dept', '请输入部门名称/类别编码')}
                <Table<DeptDirectoryItem>
                  bordered
                  size="small"
                  rowKey="deptId"
                  columns={deptColumns}
                  dataSource={filteredDepts}
                  pagination={{ pageSize: 6, showSizeChanger: false }}
                  rowSelection={{
                    preserveSelectedRowKeys: true,
                    selectedRowKeys: draft.deptIds,
                    onChange: (keys) => updateKeys('deptIds', keys),
                  }}
                />
              </>
            ),
          },
          {
            key: 'role',
            label: '角色',
            children: (
              <>
                {renderToolbar('role', '请输入角色名称')}
                <Table<RoleDirectoryItem>
                  bordered
                  size="small"
                  rowKey="roleId"
                  columns={roleColumns}
                  dataSource={filteredRoles}
                  pagination={{ pageSize: 6, showSizeChanger: false }}
                  rowSelection={{
                    preserveSelectedRowKeys: true,
                    selectedRowKeys: draft.roleIds,
                    onChange: (keys) => updateKeys('roleIds', keys),
                  }}
                />
              </>
            ),
          },
        ]}
      />
    </Modal>
  );
};

export default PushTargetSelectorModal;
