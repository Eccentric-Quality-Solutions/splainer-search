import { describe, it, expect } from 'vitest';
import SearchApiDocFactory from '../../../factories/searchApiDocFactory.js';

describe('Factory: SearchApiDocFactory', function () {
  it('should be defined', function () {
    expect(SearchApiDocFactory).toBeDefined();
  });

  it('should create a doc with fields as properties', function () {
    var mockDoc = {
      id: 'test123',
      title: 'Test Title',
      description: 'A description',
    };

    var options = {};
    var doc = new SearchApiDocFactory(mockDoc, options);

    expect(doc.id).toEqual('test123');
    expect(doc.title).toEqual('Test Title');
    expect(doc.description).toEqual('A description');
  });

  it('should flatten single-element arrays', function () {
    var mockDoc = {
      id: 'test123',
      title: ['Single Title'],
      tags: ['tag1', 'tag2', 'tag3'],
      description: 'Regular string',
    };

    var options = {};
    var doc = new SearchApiDocFactory(mockDoc, options);

    expect(doc.title).toEqual('Single Title');
    expect(doc.tags).toEqual(['tag1', 'tag2', 'tag3']);
    expect(doc.description).toEqual('Regular string');
  });

  it('should not flatten empty arrays', function () {
    var mockDoc = {
      id: 'test123',
      tags: [],
    };

    var options = {};
    var doc = new SearchApiDocFactory(mockDoc, options);

    expect(doc.tags).toEqual([]);
  });

  it('should handle null and undefined field values', function () {
    var mockDoc = {
      id: 'test123',
      title: null,
      description: undefined,
      name: 'valid',
    };

    var options = {};
    var doc = new SearchApiDocFactory(mockDoc, options);

    expect(doc.title).toBeNull();
    expect(doc.description).toBeUndefined();
    expect(doc.name).toEqual('valid');
  });

  it('origin() returns properties without doc', function () {
    var mockDoc = {
      id: 'test123',
      title: 'Test Title',
      description: 'Test Description',
    };

    var options = {};
    var doc = new SearchApiDocFactory(mockDoc, options);
    var src = doc.origin();

    expect(src.title).toEqual('Test Title');
    expect(src.description).toEqual('Test Description');
    expect(src.id).toEqual('test123');
    expect(src.doc).toBeUndefined();
  });

  it('origin() excludes function properties', function () {
    var mockDoc = {
      id: 'test123',
      title: 'Test',
    };

    var options = {};
    var doc = new SearchApiDocFactory(mockDoc, options);
    var src = doc.origin();

    expect(src._url).toBeUndefined();
    expect(src.explain).toBeUndefined();
    expect(src.snippet).toBeUndefined();
    expect(src.highlight).toBeUndefined();
    expect(src.origin).toBeUndefined();
  });

  it('_url() returns null', function () {
    var mockDoc = {
      id: 'test123',
      title: 'Test',
    };

    var options = {};
    var doc = new SearchApiDocFactory(mockDoc, options);

    expect(doc._url()).toBeNull();
  });

  it('explain() returns empty object', function () {
    var mockDoc = {
      id: 'test123',
      title: 'Test',
    };

    var options = {};
    var doc = new SearchApiDocFactory(mockDoc, options);

    expect(doc.explain()).toEqual({});
  });

  it('snippet() returns null', function () {
    var mockDoc = {
      id: 'test123',
      title: 'Test',
    };

    var options = {};
    var doc = new SearchApiDocFactory(mockDoc, options);

    expect(doc.snippet()).toBeNull();
  });

  it('highlight() returns null', function () {
    var mockDoc = {
      id: 'test123',
      title: 'Test',
    };

    var options = {};
    var doc = new SearchApiDocFactory(mockDoc, options);

    expect(doc.highlight()).toBeNull();
  });

  it('fieldsProperty() returns self (the doc instance)', function () {
    var mockDoc = {
      id: 'test123',
      title: 'Test',
      category: 'books',
    };

    var options = {};
    var doc = new SearchApiDocFactory(mockDoc, options);
    var fp = doc.fieldsProperty();

    expect(fp.id).toEqual('test123');
    expect(fp.title).toEqual('Test');
    expect(fp.category).toEqual('books');
  });

  it('handles complex nested objects', function () {
    var mockDoc = {
      id: 'test123',
      metadata: {
        author: 'Jane Doe',
        year: 2024,
      },
      scores: [42],
    };

    var options = {};
    var doc = new SearchApiDocFactory(mockDoc, options);

    expect(doc.metadata).toEqual({ author: 'Jane Doe', year: 2024 });
    expect(doc.scores).toEqual(42);
  });
});
