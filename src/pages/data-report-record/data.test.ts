import {
  buildBatchQueryJson,
  buildErrorQueryJson,
  buildReportRecords,
  buildRequestJson,
  buildSubmitResponseJson,
  type DataReportRecord,
  getInterfaceDataFields,
} from './data';

describe('data-report-record data', () => {
  const records = buildReportRecords();
  const countStage = (stage: DataReportRecord['stage']) =>
    records.filter((record) => record.stage === stage).length;

  it('按三层状态生成 602 条记录', () => {
    expect(records).toHaveLength(602);
    expect(countStage('not_submitted')).toBe(18);
    expect(countStage('request_failed')).toBe(24);
    expect(countStage('processing')).toBe(48);
    expect(countStage('unknown')).toBe(10);
    expect(countStage('success')).toBe(340);
    expect(countStage('failed')).toBe(162);
    expect(
      records.find((record) => record.stage === 'not_submitted')?.attempt,
    ).toBe(0);
  });

  it('首屏 10 条覆盖不同上报阶段，并带通用业务字段', () => {
    expect(records.slice(0, 10).map((record) => record.stage)).toEqual([
      'success',
      'processing',
      'failed',
      'success',
      'unknown',
      'request_failed',
      'not_submitted',
      'success',
      'failed',
      'success',
    ]);
    expect(records[0]).toMatchObject({
      requestType: 1,
      interfaceName: '风险单元',
      payloadFields: { riskUnitName: '1#储罐区' },
      jobId: '21253886854361112577',
      applyNo: 'WZLNGDH20261125002',
      jobContent: '区变二外楼梯护栏焊接修复',
      longitude: '121.083783',
    });
  });

  it('覆盖规范中的 9 类上报接口', () => {
    const requestTypes = new Set(records.map((record) => record.requestType));
    expect(requestTypes.size).toBe(9);
    expect([...requestTypes].sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(
      records.filter((record) => record.requestType === 9).length,
    ).toBeGreaterThan(0);
    expect(records[0].interfacePath).toBe('/v2/data/receive/receiveUnitList');
  });

  it('批次状态与记录状态、错误数保持一致', () => {
    const batches = new Map<string, DataReportRecord[]>();
    records
      .filter((record) => record.batchId)
      .forEach((record) => {
        const group = batches.get(record.batchId as string) ?? [];
        group.push(record);
        batches.set(record.batchId as string, group);
      });

    batches.forEach((group) => {
      const first = group[0];
      expect(group.every((record) => record.batchTotal === group.length)).toBe(
        true,
      );
      expect(
        group.every((record) => record.requestType === first.requestType),
      ).toBe(true);
      expect(
        group.every(
          (record) => record.batchErrorCount === first.batchErrorCount,
        ),
      ).toBe(true);
      expect(
        group.every(
          (record) =>
            record.batchErrorIds.join(',') === first.batchErrorIds.join(','),
        ),
      ).toBe(true);

      if (first.batchStatus === 2) {
        expect(first.batchErrorCount).toBe(0);
      }
      if (first.batchStatus === 3) {
        expect(first.batchErrorCount).toBeGreaterThan(0);
      }
    });

    expect(new Set(records.map((record) => record.reportId)).size).toBe(602);
    expect(new Set(records.map((record) => record.key)).size).toBe(602);
  });

  it('单批次不超过 200 条，失败数控制在几十条', () => {
    const batches = new Map<string, DataReportRecord[]>();
    records
      .filter((record) => record.batchId)
      .forEach((record) => {
        const group = batches.get(record.batchId as string) ?? [];
        group.push(record);
        batches.set(record.batchId as string, group);
      });

    const totals = [...batches.values()].map((group) => group.length);
    const errorCounts = [...batches.values()].map(
      (group) => group.filter((record) => record.stage === 'failed').length,
    );

    expect(Math.max(...totals)).toBeLessThanOrEqual(200);
    expect(Math.max(...errorCounts)).toBeLessThan(100);
    expect(Math.max(...totals)).toBeGreaterThan(10);
    expect(Math.max(...errorCounts)).toBeGreaterThanOrEqual(10);
  });

  it('4.1 批次查询结果能区分成功、失败与查询失败', () => {
    const success = records.find(
      (record) => record.stage === 'success' && record.batchErrorCount === 0,
    );
    const partial = records.find(
      (record) => record.stage === 'success' && record.batchErrorCount > 0,
    );
    const unknown = records.find((record) => record.stage === 'unknown');

    if (!success || !partial || !unknown) {
      throw new Error('测试数据缺少成功、部分失败或结果未知记录');
    }

    expect(JSON.parse(buildBatchQueryJson(success)).obj[0].status).toBe(2);
    expect(
      JSON.parse(buildBatchQueryJson(partial)).obj[0].statistics.errorCount,
    ).toBeGreaterThan(0);
    expect(JSON.parse(buildBatchQueryJson(unknown)).code).toBe(0);
  });

  it('上报请求按接口生成规范业务字段，不携带前端聚合字段', () => {
    const request = JSON.parse(buildRequestJson(records[0]));
    expect(Array.isArray(request.data)).toBe(true);
    expect(request.data[0]).toMatchObject({
      id: records[0].reportId,
      riskUnitName: records[0].payloadFields.riskUnitName,
    });
    expect(request.data[0].requestType).toBeUndefined();
    expect(request.data[0].businessId).toBeUndefined();
    expect(request.data[0].businessName).toBeUndefined();

    const danger = records.find((record) => record.requestType === 4);
    if (!danger) {
      throw new Error('测试数据缺少隐患信息记录');
    }
    const dangerRequest = JSON.parse(buildRequestJson(danger));
    expect(dangerRequest.data[0].dangerName).toBe(
      danger.payloadFields.dangerName,
    );
    expect(dangerRequest.data[0].requestType).toBeUndefined();

    const checkRecord = records.find((record) => record.requestType === 6);
    if (!checkRecord) {
      throw new Error('测试数据缺少隐患排查记录');
    }
    const checkRecordRequest = JSON.parse(buildRequestJson(checkRecord));
    expect(checkRecordRequest.data[0].checkTaskId).toBe(checkRecord.reportId);
    expect(checkRecordRequest.data[0].businessName).toBeUndefined();
  });

  it('按接口生成规范业务字段，详情与原始报文使用同一份数据', () => {
    for (let requestType = 1; requestType <= 9; requestType += 1) {
      const record = records.find((item) => item.requestType === requestType);
      if (!record) {
        throw new Error(`测试数据缺少 requestType=${requestType} 的记录`);
      }

      const requestData = JSON.parse(buildRequestJson(record)).data[0];
      const fields = getInterfaceDataFields(record);

      expect(fields.length).toBeGreaterThan(0);
      expect(fields.every((field) => field.label.length > 0)).toBe(true);
      expect(requestData.businessId).toBeUndefined();
      expect(requestData.businessName).toBeUndefined();
      fields.forEach((field) => {
        expect(requestData[field.key]).toBe(field.value);
      });
    }

    const danger = records.find((record) => record.requestType === 4);
    const checkRecord = records.find((record) => record.requestType === 6);
    const checkResult = records.find((record) => record.requestType === 9);

    if (!danger || !checkRecord || !checkResult) {
      throw new Error('测试数据缺少隐患/排查记录/检查情况记录');
    }

    expect(getInterfaceDataFields(danger).map((field) => field.key)).toEqual(
      expect.arrayContaining([
        'hazardCode',
        'dangerDesc',
        'checkAcceptTime',
        'dangerManageDeadline',
      ]),
    );
    expect(
      getInterfaceDataFields(checkRecord).map((field) => field.key),
    ).toEqual(
      expect.arrayContaining(['checkTaskId', 'checkTime', 'createByMobile']),
    );
    expect(
      getInterfaceDataFields(checkResult).map((field) => field.key),
    ).toEqual(
      expect.arrayContaining([
        'hazardCode',
        'taskId',
        'checkDate',
        'resultStatus',
      ]),
    );
  });

  it('提交响应按受理结果返回 batchId 或请求失败原因', () => {
    expect(buildSubmitResponseJson(records[0])).toContain('"batchId"');
    const requestFailed = records.find(
      (record) => record.stage === 'request_failed',
    );
    const notSubmitted = records.find(
      (record) => record.stage === 'not_submitted',
    );

    if (!requestFailed || !notSubmitted) {
      throw new Error('测试数据缺少请求失败或未提交记录');
    }
    expect(JSON.parse(buildSubmitResponseJson(requestFailed)).code).toBe(0);
    expect(buildSubmitResponseJson(notSubmitted)).toContain('尚未提交');
  });

  it('4.2 错误明细返回失败原因', () => {
    const failed = records.find((record) => record.stage === 'failed');
    if (!failed) {
      throw new Error('测试数据缺少失败记录');
    }

    const detail = JSON.parse(buildErrorQueryJson(failed)).obj[0];
    expect(detail.id).toBe(failed.reportId);
    expect(detail.batchId).toBe(failed.batchId);
    expect(detail.companyCode).toBe(failed.companyCode);
    expect(detail.requestType).toBe(String(failed.requestType));
    expect(detail.failReason).toBe(failed.failReason);
  });

  it('9 类接口的详情字段与原始报文一致', () => {
    for (let requestType = 1; requestType <= 9; requestType += 1) {
      const record = records.find((item) => item.requestType === requestType);
      if (!record) {
        throw new Error(`缺少接口 ${requestType} 的记录`);
      }

      const fields = getInterfaceDataFields(record);
      expect(fields.length).toBeGreaterThan(0);

      const payload = JSON.parse(buildRequestJson(record)).data[0];
      for (const field of fields) {
        expect(field.label).not.toBe(field.key);
        expect(payload[field.key]).toBe(field.value);
        expect(field.value).not.toContain('NaN');
      }
    }
  });

  it('业务字段覆盖接口返回的全部字段', () => {
    for (let requestType = 1; requestType <= 9; requestType += 1) {
      const record = records.find((item) => item.requestType === requestType);
      if (!record) {
        throw new Error(`缺少接口 ${requestType} 的记录`);
      }

      const fields = getInterfaceDataFields(record);
      const payload = JSON.parse(buildRequestJson(record)).data[0];
      const expectedKeys = Object.keys(payload).filter(
        (key) => key !== 'id' && key !== 'companyCode',
      );

      expect(fields.map((field) => field.key)).toEqual(expectedKeys);
    }
  });

  it('详情字段的枚举值展示为对应含义', () => {
    const danger = records.find((item) => item.requestType === 4);
    if (!danger) {
      throw new Error('缺少隐患信息记录');
    }

    const level = getInterfaceDataFields(danger).find(
      (field) => field.key === 'dangerLevel',
    );
    expect(level).toBeDefined();
    expect(level?.displayValue).not.toBe(level?.value);
    expect(['一般隐患', '重大隐患']).toContain(level?.displayValue);
  });
});
