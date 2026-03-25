'use strict';

const addFieldOfType = function (fieldSpec, fieldType, fieldName, fieldOptions) {
  if (['f', 'func', 'function'].includes(fieldType)) {
    if (!fieldSpec.hasOwnProperty('functions')) {
      fieldSpec.functions = [];
    }
    // a function query function:foo is really foo:$foo
    if (fieldName.startsWith('$')) {
      fieldName = fieldName.slice(1);
    }
    fieldName = fieldName + ':$' + fieldName;
    fieldSpec.functions.push(fieldName);
  }
  if (['highlight', 'hl'].includes(fieldType)) {
    if (!fieldSpec.hasOwnProperty('highlights')) {
      fieldSpec.highlights = [];
    }
    fieldSpec.highlights.push(fieldName);
  }
  if (fieldType === 'media') {
    if (!fieldSpec.hasOwnProperty('embeds')) {
      fieldSpec.embeds = [];
    }

    fieldSpec.embeds.push(fieldName);
  }
  if (fieldType === 'translate') {
    if (!fieldSpec.hasOwnProperty('translations')) {
      fieldSpec.translations = [];
    }

    fieldSpec.translations.push(fieldName);
  }
  if (fieldType === 'unabridged') {
    if (!fieldSpec.hasOwnProperty('unabridgeds')) {
      fieldSpec.unabridgeds = [];
    }

    fieldSpec.unabridgeds.push(fieldName);
  }
  if (fieldType === 'sub') {
    if (!fieldSpec.hasOwnProperty('subs')) {
      fieldSpec.subs = [];
    }
    if (fieldSpec.subs !== '*') {
      fieldSpec.subs.push(fieldName);
    }
    if (fieldName === '*') {
      fieldSpec.subs = '*';
    }
  } else if (!fieldSpec.hasOwnProperty(fieldType)) {
    fieldSpec[fieldType] = fieldName;
    fieldSpec[fieldType + '_options'] = fieldOptions;
  }
  fieldSpec.fields.push(fieldName);
};

// Populate field spec from a field spec string
const populateFieldSpec = function (fieldSpec, fieldSpecStr) {
  const fieldSpecs = [];
  let fieldSpecStrToConsume = fieldSpecStr.split('+').join(' ');
  for (let chunkEnd = -1; fieldSpecStrToConsume.length > 0; ) {
    if (fieldSpecStrToConsume[0] === '{') {
      chunkEnd = fieldSpecStrToConsume.indexOf('}') + 1;
    } else {
      chunkEnd = fieldSpecStrToConsume.search(/[\s,]+/);
      if (chunkEnd === -1) {
        chunkEnd = fieldSpecStrToConsume.length;
      }
    }
    fieldSpecs.push(fieldSpecStrToConsume.substr(0, chunkEnd));
    fieldSpecStrToConsume = fieldSpecStrToConsume.substr(
      chunkEnd + 1,
      fieldSpecStrToConsume.length
    );
  }

  fieldSpecs.forEach(function (aField) {
    let fieldTypes = null;
    let fieldName = null;
    let fieldOptions = null;
    if (aField[0] === '{') {
      const fieldDefinition = JSON.parse(aField);

      fieldName = fieldDefinition.name;
      fieldTypes = [fieldDefinition.type];
      delete fieldDefinition.name;
      delete fieldDefinition.type;
      fieldOptions = fieldDefinition;
    } else {
      const specElements = aField.split(':');
      if (specElements.length === 1) {
        fieldName = specElements[0];
        if (fieldSpec.hasOwnProperty('title')) {
          fieldTypes = ['sub'];
        } else {
          fieldTypes = ['title'];
        }
      } else if (specElements.length > 1) {
        fieldName = specElements.pop();
        fieldTypes = specElements;
      }
    }

    if (fieldTypes && fieldName) {
      fieldTypes.forEach(function (fieldType) {
        addFieldOfType(fieldSpec, fieldType, fieldName, fieldOptions);
      });
    }
  });
};

const FieldSpec = function (fieldSpecStr) {
  this.fields = [];
  this.fieldSpecStr = fieldSpecStr;
  populateFieldSpec(this, fieldSpecStr);
  if (!this.hasOwnProperty('id')) {
    this.id = 'id';
    this.fields.push('id');
  }

  if (!this.hasOwnProperty('title')) {
    this.title = this.id;
  }

  this.fieldList = function () {
    if (this.hasOwnProperty('subs') && this.subs === '*') {
      return '*';
    }
    const rVal = [this.id];
    this.forEachField(function (fieldName) {
      rVal.push(fieldName);
    });
    return rVal;
  };

  this.highlightFieldList = function () {
    return this.highlights;
  };

  // Execute innerBody for each (non id) field
  this.forEachField = function (innerBody) {
    if (this.hasOwnProperty('title')) {
      innerBody(this.title);
    }
    if (this.hasOwnProperty('thumb')) {
      innerBody(this.thumb);
    }
    if (this.hasOwnProperty('image')) {
      innerBody(this.image);
    }
    if (this.embeds) {
      this.embeds.forEach(function (embed) {
        innerBody(embed);
      });
    }
    if (this.translations) {
      this.translations.forEach(function (translate) {
        innerBody(translate);
      });
    }
    if (this.unabridgeds) {
      this.unabridgeds.forEach(function (unabridged) {
        innerBody(unabridged);
      });
    }
    if (this.highlights) {
      this.highlights.forEach(function (hl) {
        innerBody(hl);
      });
    }
    if (this.subs && this.subs !== '*') {
      this.subs.forEach(function (sub) {
        innerBody(sub);
      });
    }
    if (this.functions) {
      this.functions.forEach(function (func) {
        innerBody(func);
      });
    }
  };
};

const transformFieldSpec = function (fieldSpecStr) {
  const defFieldSpec = 'id:id title:id *';
  if (fieldSpecStr === null || fieldSpecStr.trim().length === 0) {
    return defFieldSpec;
  }

  const fieldSpecs = fieldSpecStr.split(/[\s,]+/);
  if (fieldSpecs[0] === '*') {
    return defFieldSpec;
  }
  return fieldSpecStr;
};

function createFieldSpec(fieldSpecStr) {
  fieldSpecStr = transformFieldSpec(fieldSpecStr);
  return new FieldSpec(fieldSpecStr);
}

export const fieldSpecSvc = { createFieldSpec };
export { createFieldSpec };
