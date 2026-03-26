import { describe, it, expect } from 'vitest';
import VectaraDocFactory from '../../../factories/vectaraDocFactory.js';

describe('Factory: VectaraDocFactory', function () {
  it('should be defined', function () {
    expect(VectaraDocFactory).toBeDefined();
  });

  it('should create a doc from metadata array with fields accessible as properties', function () {
    var mockDoc = {
      id: 'doc1',
      metadata: [
        { name: 'title', value: 'Test Title' },
        { name: 'author', value: 'John Doe' },
        { name: 'year', value: '2023' },
      ],
    };

    var options = {};
    var doc = new VectaraDocFactory(mockDoc, options);

    expect(doc.title).toEqual('Test Title');
    expect(doc.author).toEqual('John Doe');
    expect(doc.year).toEqual('2023');
  });

  it('should flatten single-element arrays from metadata values', function () {
    var mockDoc = {
      id: 'doc1',
      metadata: [
        { name: 'title', value: ['Single Title'] },
        { name: 'tags', value: ['tag1', 'tag2', 'tag3'] },
      ],
    };

    var options = {};
    var doc = new VectaraDocFactory(mockDoc, options);

    expect(doc.title).toEqual('Single Title');
    expect(doc.tags).toEqual(['tag1', 'tag2', 'tag3']);
  });

  it('should not flatten non-array values', function () {
    var mockDoc = {
      id: 'doc1',
      metadata: [
        { name: 'title', value: 'Plain String' },
        { name: 'count', value: 42 },
      ],
    };

    var options = {};
    var doc = new VectaraDocFactory(mockDoc, options);

    expect(doc.title).toEqual('Plain String');
    expect(doc.count).toEqual(42);
  });

  it('origin() returns properties without doc, metadata, and opts', function () {
    var mockDoc = {
      id: 'doc1',
      metadata: [
        { name: 'title', value: 'Test Title' },
        { name: 'description', value: 'A description' },
      ],
    };

    var options = {};
    var doc = new VectaraDocFactory(mockDoc, options);
    var src = doc.origin();

    expect(src.title).toEqual('Test Title');
    expect(src.description).toEqual('A description');
    expect(src.id).toEqual('doc1');
    expect(src.doc).toBeUndefined();
    expect(src.metadata).toBeUndefined();
    expect(src.opts).toBeUndefined();
  });

  it('origin() excludes function properties', function () {
    var mockDoc = {
      id: 'doc1',
      metadata: [{ name: 'title', value: 'Test' }],
    };

    var options = {};
    var doc = new VectaraDocFactory(mockDoc, options);
    var src = doc.origin();

    // Functions from prototype should not appear
    expect(src._url).toBeUndefined();
    expect(src.explain).toBeUndefined();
    expect(src.snippet).toBeUndefined();
    expect(src.highlight).toBeUndefined();
    expect(src.origin).toBeUndefined();
  });

  it('_url() returns unavailable', function () {
    var mockDoc = {
      id: 'doc1',
      metadata: [{ name: 'title', value: 'Test' }],
    };

    var options = {};
    var doc = new VectaraDocFactory(mockDoc, options);

    expect(doc._url()).toEqual('unavailable');
  });

  it('explain() returns empty object', function () {
    var mockDoc = {
      id: 'doc1',
      metadata: [{ name: 'title', value: 'Test' }],
    };

    var options = {};
    var doc = new VectaraDocFactory(mockDoc, options);

    expect(doc.explain()).toEqual({});
  });

  it('snippet() returns null', function () {
    var mockDoc = {
      id: 'doc1',
      metadata: [{ name: 'title', value: 'Test' }],
    };

    var options = {};
    var doc = new VectaraDocFactory(mockDoc, options);

    expect(doc.snippet()).toBeNull();
  });

  it('highlight() returns null', function () {
    var mockDoc = {
      id: 'doc1',
      metadata: [{ name: 'title', value: 'Test' }],
    };

    var options = {};
    var doc = new VectaraDocFactory(mockDoc, options);

    expect(doc.highlight()).toBeNull();
  });

  it('fieldsProperty() converts metadata array to key-value object', function () {
    var mockDoc = {
      id: 'doc1',
      metadata: [
        { name: 'field_a', value: 'value_a' },
        { name: 'field_b', value: 'value_b' },
        { name: 'field_c', value: 'value_c' },
      ],
    };

    var options = {};
    var doc = new VectaraDocFactory(mockDoc, options);
    var fp = doc.fieldsProperty();

    expect(fp).toEqual({
      field_a: 'value_a',
      field_b: 'value_b',
      field_c: 'value_c',
    });
  });

  it('handles empty metadata array', function () {
    var mockDoc = {
      id: 'doc1',
      metadata: [],
    };

    var options = {};
    var doc = new VectaraDocFactory(mockDoc, options);
    var fp = doc.fieldsProperty();

    expect(fp).toEqual({});
  });
});
