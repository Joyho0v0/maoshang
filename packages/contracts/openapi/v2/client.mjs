export const operations = {
  "getCsrfTokenV2": {
    "operationId": "getCsrfTokenV2",
    "method": "GET",
    "path": "/auth/csrf",
    "parameters": [],
    "responses": {
      "200": {
        "schema": "CsrfToken",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "getCurrentSessionV2": {
    "operationId": "getCurrentSessionV2",
    "method": "GET",
    "path": "/auth/sessions/current",
    "parameters": [],
    "responses": {
      "200": {
        "schema": "Session",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "getCommandStatusV2": {
    "operationId": "getCommandStatusV2",
    "method": "GET",
    "path": "/commands/status",
    "parameters": [
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "X-Command-Operation",
        "in": "header",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/CommandOperationIdV2"
        },
        "$ref": "#/components/parameters/CommandOperationHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "CommandStatus",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": false,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "listProductsV2": {
    "operationId": "listProductsV2",
    "method": "GET",
    "path": "/products",
    "parameters": [
      {
        "name": "page[after]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/CursorV2"
        },
        "$ref": "#/components/parameters/PageAfter"
      },
      {
        "name": "page[size]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 20
        },
        "$ref": "#/components/parameters/PageSize"
      },
      {
        "name": "filter[status]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "string",
          "enum": [
            "ACTIVE",
            "INACTIVE"
          ]
        },
        "$ref": "#/components/parameters/ProductStatusFilter"
      },
      {
        "name": "sort",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/ProductSortV2"
        },
        "$ref": "#/components/parameters/ProductSort"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "ProductPage",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    },
    "cursorBinding": {
      "fields": [
        "version",
        "operation",
        "resource",
        "organization",
        "scopeFingerprint",
        "authzVersion",
        "sort",
        "filters",
        "pageSize",
        "lastTuple"
      ],
      "resource": "PRODUCT",
      "defaultSort": "-updatedAt,-id",
      "filterAllowlist": [
        "ACTIVE",
        "INACTIVE"
      ],
      "collation": "C",
      "tieBreaker": "id"
    }
  },
  "createProductV2": {
    "operationId": "createProductV2",
    "method": "POST",
    "path": "/products",
    "requestSchema": "ProductCreateRequestV2",
    "parameters": [
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "201": {
        "schema": "ProductV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Location": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^/api/v2/[A-Za-z0-9._~!$&'()*+,;=:@/-]+$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "getProductV2": {
    "operationId": "getProductV2",
    "method": "GET",
    "path": "/products/{id}",
    "parameters": [
      {
        "name": "id",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/ResourceId"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "ProductV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "updateProductV2": {
    "operationId": "updateProductV2",
    "method": "PATCH",
    "path": "/products/{id}",
    "requestSchema": "ProductUpdateRequestV2",
    "parameters": [
      {
        "name": "id",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/ResourceId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "ProductV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "listSkusV2": {
    "operationId": "listSkusV2",
    "method": "GET",
    "path": "/skus",
    "parameters": [
      {
        "name": "page[after]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/CursorV2"
        },
        "$ref": "#/components/parameters/PageAfter"
      },
      {
        "name": "page[size]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 20
        },
        "$ref": "#/components/parameters/PageSize"
      },
      {
        "name": "filter[status]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "string",
          "enum": [
            "ACTIVE",
            "INACTIVE"
          ]
        },
        "$ref": "#/components/parameters/SkuStatusFilter"
      },
      {
        "name": "sort",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/SkuSortV2"
        },
        "$ref": "#/components/parameters/SkuSort"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "SkuPage",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    },
    "cursorBinding": {
      "fields": [
        "version",
        "operation",
        "resource",
        "organization",
        "scopeFingerprint",
        "authzVersion",
        "sort",
        "filters",
        "pageSize",
        "lastTuple"
      ],
      "resource": "SKU",
      "defaultSort": "-updatedAt,-id",
      "filterAllowlist": [
        "ACTIVE",
        "INACTIVE"
      ],
      "collation": "C",
      "tieBreaker": "id"
    }
  },
  "createSkuV2": {
    "operationId": "createSkuV2",
    "method": "POST",
    "path": "/skus",
    "requestSchema": "SkuCreateRequestV2",
    "parameters": [
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "201": {
        "schema": "SkuV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Location": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^/api/v2/[A-Za-z0-9._~!$&'()*+,;=:@/-]+$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "getSkuV2": {
    "operationId": "getSkuV2",
    "method": "GET",
    "path": "/skus/{id}",
    "parameters": [
      {
        "name": "id",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/ResourceId"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "SkuV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "updateSkuV2": {
    "operationId": "updateSkuV2",
    "method": "PATCH",
    "path": "/skus/{id}",
    "requestSchema": "SkuUpdateRequestV2",
    "parameters": [
      {
        "name": "id",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/ResourceId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "SkuV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "listOrdersV2": {
    "operationId": "listOrdersV2",
    "method": "GET",
    "path": "/orders",
    "parameters": [
      {
        "name": "page[after]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/CursorV2"
        },
        "$ref": "#/components/parameters/PageAfter"
      },
      {
        "name": "page[size]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 20
        },
        "$ref": "#/components/parameters/PageSize"
      },
      {
        "name": "filter[status]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "string",
          "enum": [
            "DRAFT",
            "CONFIRMED",
            "FULFILLED",
            "CANCELLED"
          ]
        },
        "$ref": "#/components/parameters/OrderStatusFilter"
      },
      {
        "name": "sort",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/OrderSortV2"
        },
        "$ref": "#/components/parameters/OrderSort"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "OrderPage",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    },
    "cursorBinding": {
      "fields": [
        "version",
        "operation",
        "resource",
        "organization",
        "scopeFingerprint",
        "authzVersion",
        "sort",
        "filters",
        "pageSize",
        "lastTuple"
      ],
      "resource": "ORDER",
      "defaultSort": "-updatedAt,-id",
      "filterAllowlist": [
        "DRAFT",
        "CONFIRMED",
        "FULFILLED",
        "CANCELLED"
      ],
      "collation": "C",
      "tieBreaker": "id"
    }
  },
  "createOrderV2": {
    "operationId": "createOrderV2",
    "method": "POST",
    "path": "/orders",
    "requestSchema": "OrderCreateRequestV2",
    "parameters": [
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "201": {
        "schema": "OrderV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Location": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^/api/v2/[A-Za-z0-9._~!$&'()*+,;=:@/-]+$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "getOrderV2": {
    "operationId": "getOrderV2",
    "method": "GET",
    "path": "/orders/{id}",
    "parameters": [
      {
        "name": "id",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/ResourceId"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "OrderV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "updateOrderV2": {
    "operationId": "updateOrderV2",
    "method": "PATCH",
    "path": "/orders/{id}",
    "requestSchema": "OrderUpdateRequestV2",
    "parameters": [
      {
        "name": "id",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/ResourceId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "OrderV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "transitionOrderV2": {
    "operationId": "transitionOrderV2",
    "method": "POST",
    "path": "/orders/{id}/transitions",
    "requestSchema": "OrderTransitionRequestV2",
    "parameters": [
      {
        "name": "id",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/ResourceId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "OrderV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "getFileStatusV2": {
    "operationId": "getFileStatusV2",
    "method": "GET",
    "path": "/files/{fileId}",
    "parameters": [
      {
        "name": "fileId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/FileId"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "FileStatusV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "createFileDownloadIntentV2": {
    "operationId": "createFileDownloadIntentV2",
    "method": "POST",
    "path": "/files/{fileId}/download-intents",
    "parameters": [
      {
        "name": "fileId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/FileId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "FileDownloadIntentV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "listInventoryBalancesV2": {
    "operationId": "listInventoryBalancesV2",
    "method": "GET",
    "path": "/inventory/balances",
    "parameters": [
      {
        "name": "page[after]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/CursorV2"
        },
        "$ref": "#/components/parameters/PageAfter"
      },
      {
        "name": "page[size]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 20
        },
        "$ref": "#/components/parameters/PageSize"
      },
      {
        "name": "filter[skuId]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/InventoryBalanceSkuFilter"
      },
      {
        "name": "filter[locationId]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/InventoryBalanceLocationFilter"
      },
      {
        "name": "filter[belowThreshold]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "boolean"
        },
        "$ref": "#/components/parameters/InventoryBalanceBelowThresholdFilter"
      },
      {
        "name": "sort",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/InventoryBalanceSortV2"
        },
        "$ref": "#/components/parameters/InventoryBalanceSort"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "InventoryBalancePageV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    },
    "cursorBinding": {
      "version": 2,
      "operationId": "listInventoryBalancesV2",
      "resource": "INVENTORY_BALANCE",
      "fields": [
        "version",
        "operationId",
        "resource",
        "organizationId",
        "scopeFingerprint",
        "authzVersion",
        "sort",
        "normalizedFilters",
        "pageSize",
        "lastTuple"
      ],
      "defaultSort": "-updatedAt,-id",
      "filterAllowlist": [
        "skuId",
        "locationId",
        "belowThreshold"
      ],
      "tieBreaker": "id"
    }
  },
  "listInventoryMovementsV2": {
    "operationId": "listInventoryMovementsV2",
    "method": "GET",
    "path": "/inventory/movements",
    "parameters": [
      {
        "name": "page[after]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/CursorV2"
        },
        "$ref": "#/components/parameters/PageAfter"
      },
      {
        "name": "page[size]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 20
        },
        "$ref": "#/components/parameters/PageSize"
      },
      {
        "name": "filter[skuId]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/InventoryMovementSkuFilter"
      },
      {
        "name": "filter[locationId]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/InventoryMovementLocationFilter"
      },
      {
        "name": "filter[operationId]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/InventoryMovementOperationFilter"
      },
      {
        "name": "filter[reservationId]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/InventoryMovementReservationFilter"
      },
      {
        "name": "filter[movementType]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/InventoryMovementTypeV2"
        },
        "$ref": "#/components/parameters/InventoryMovementTypeFilter"
      },
      {
        "name": "sort",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/InventoryMovementSortV2"
        },
        "$ref": "#/components/parameters/InventoryMovementSort"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "InventoryMovementPageV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    },
    "cursorBinding": {
      "version": 2,
      "operationId": "listInventoryMovementsV2",
      "resource": "INVENTORY_MOVEMENT",
      "fields": [
        "version",
        "operationId",
        "resource",
        "organizationId",
        "scopeFingerprint",
        "authzVersion",
        "sort",
        "normalizedFilters",
        "pageSize",
        "lastTuple"
      ],
      "defaultSort": "-occurredAt,-id",
      "filterAllowlist": [
        "skuId",
        "locationId",
        "operationId",
        "reservationId",
        "movementType"
      ],
      "tieBreaker": "id"
    }
  },
  "listInventoryReservationsV2": {
    "operationId": "listInventoryReservationsV2",
    "method": "GET",
    "path": "/inventory/reservations",
    "parameters": [
      {
        "name": "page[after]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/CursorV2"
        },
        "$ref": "#/components/parameters/PageAfter"
      },
      {
        "name": "page[size]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 20
        },
        "$ref": "#/components/parameters/PageSize"
      },
      {
        "name": "filter[status]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/InventoryReservationStatusV2"
        },
        "$ref": "#/components/parameters/InventoryReservationStatusFilter"
      },
      {
        "name": "filter[skuId]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/InventoryReservationSkuFilter"
      },
      {
        "name": "filter[locationId]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/InventoryReservationLocationFilter"
      },
      {
        "name": "filter[orderId]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/InventoryReservationOrderFilter"
      },
      {
        "name": "filter[paymentId]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/InventoryReservationPaymentFilter"
      },
      {
        "name": "sort",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/InventoryReservationSortV2"
        },
        "$ref": "#/components/parameters/InventoryReservationSort"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "InventoryReservationPageV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    },
    "cursorBinding": {
      "version": 2,
      "operationId": "listInventoryReservationsV2",
      "resource": "INVENTORY_RESERVATION",
      "fields": [
        "version",
        "operationId",
        "resource",
        "organizationId",
        "scopeFingerprint",
        "authzVersion",
        "sort",
        "normalizedFilters",
        "pageSize",
        "lastTuple"
      ],
      "defaultSort": "-updatedAt,-id",
      "filterAllowlist": [
        "status",
        "skuId",
        "locationId",
        "orderId",
        "paymentId"
      ],
      "tieBreaker": "id"
    }
  },
  "getInventoryReservationV2": {
    "operationId": "getInventoryReservationV2",
    "method": "GET",
    "path": "/inventory/reservations/{reservationId}",
    "parameters": [
      {
        "name": "reservationId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/ReservationId"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "InventoryReservationV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "releaseInventoryReservationV2": {
    "operationId": "releaseInventoryReservationV2",
    "method": "POST",
    "path": "/inventory/reservations/{reservationId}/release",
    "requestSchema": "InventoryReservationReleaseRequestV2",
    "parameters": [
      {
        "name": "reservationId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/ReservationId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdRequiredHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "InventoryReservationCommandResultV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "issueInventoryReservationV2": {
    "operationId": "issueInventoryReservationV2",
    "method": "POST",
    "path": "/inventory/reservations/{reservationId}/issue",
    "requestSchema": "InventoryReservationIssueRequestV2",
    "parameters": [
      {
        "name": "reservationId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/ReservationId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdRequiredHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "InventoryReservationCommandResultV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "listSimpleInventoryObservationsV2": {
    "operationId": "listSimpleInventoryObservationsV2",
    "method": "GET",
    "path": "/inventory/observations",
    "parameters": [
      {
        "name": "page[after]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/CursorV2"
        },
        "$ref": "#/components/parameters/PageAfter"
      },
      {
        "name": "page[size]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 20
        },
        "$ref": "#/components/parameters/PageSize"
      },
      {
        "name": "filter[skuId]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/InventoryObservationSkuFilter"
      },
      {
        "name": "filter[availabilityStatus]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/AvailabilityStatusV2"
        },
        "$ref": "#/components/parameters/InventoryObservationStatusFilter"
      },
      {
        "name": "sort",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/InventoryObservationSortV2"
        },
        "$ref": "#/components/parameters/InventoryObservationSort"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "SimpleInventoryObservationPageV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    },
    "cursorBinding": {
      "version": 2,
      "operationId": "listSimpleInventoryObservationsV2",
      "resource": "INVENTORY_OBSERVATION",
      "fields": [
        "version",
        "operationId",
        "resource",
        "organizationId",
        "scopeFingerprint",
        "authzVersion",
        "sort",
        "normalizedFilters",
        "pageSize",
        "lastTuple"
      ],
      "defaultSort": "-observedAt,-id",
      "filterAllowlist": [
        "skuId",
        "availabilityStatus"
      ],
      "tieBreaker": "id"
    }
  },
  "createSimpleInventoryObservationV2": {
    "operationId": "createSimpleInventoryObservationV2",
    "method": "POST",
    "path": "/inventory/observations",
    "requestSchema": "InventoryObservationCreateRequestV2",
    "parameters": [
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdRequiredHeader"
      }
    ],
    "responses": {
      "201": {
        "schema": "SimpleInventoryObservationV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Location": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^/api/v2/[A-Za-z0-9._~!$&'()*+,;=:@/-]+$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    },
    "locationTemplate": "/api/v2/inventory/observations/{id}"
  },
  "getSimpleInventoryObservationV2": {
    "operationId": "getSimpleInventoryObservationV2",
    "method": "GET",
    "path": "/inventory/observations/{observationId}",
    "parameters": [
      {
        "name": "observationId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/ObservationId"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "SimpleInventoryObservationV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "getInventoryOperationV2": {
    "operationId": "getInventoryOperationV2",
    "method": "GET",
    "path": "/inventory/operations/{operationId}",
    "parameters": [
      {
        "name": "operationId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/OperationId"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "InventoryOperationV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "createInitialReceiptV2": {
    "operationId": "createInitialReceiptV2",
    "method": "POST",
    "path": "/inventory/initial-receipts",
    "requestSchema": "InventoryInitialReceiptCreateRequestV2",
    "parameters": [
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdRequiredHeader"
      }
    ],
    "responses": {
      "201": {
        "schema": "InventoryOperationV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Location": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^/api/v2/[A-Za-z0-9._~!$&'()*+,;=:@/-]+$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    },
    "locationTemplate": "/api/v2/inventory/operations/{id}"
  },
  "createInventoryReceiptV2": {
    "operationId": "createInventoryReceiptV2",
    "method": "POST",
    "path": "/inventory/receipts",
    "requestSchema": "InventoryReceiptCreateRequestV2",
    "parameters": [
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdRequiredHeader"
      }
    ],
    "responses": {
      "201": {
        "schema": "InventoryOperationV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Location": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^/api/v2/[A-Za-z0-9._~!$&'()*+,;=:@/-]+$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    },
    "locationTemplate": "/api/v2/inventory/operations/{id}"
  },
  "createInventoryAdjustmentV2": {
    "operationId": "createInventoryAdjustmentV2",
    "method": "POST",
    "path": "/inventory/adjustments",
    "requestSchema": "InventoryAdjustmentCreateRequestV2",
    "parameters": [
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdRequiredHeader"
      }
    ],
    "responses": {
      "201": {
        "schema": "InventoryOperationV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Location": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^/api/v2/[A-Za-z0-9._~!$&'()*+,;=:@/-]+$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    },
    "locationTemplate": "/api/v2/inventory/operations/{id}"
  },
  "reverseInventoryOperationV2": {
    "operationId": "reverseInventoryOperationV2",
    "method": "POST",
    "path": "/inventory/operations/{operationId}/reverse",
    "requestSchema": "InventoryOperationReverseRequestV2",
    "parameters": [
      {
        "name": "operationId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/OperationId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdRequiredHeader"
      }
    ],
    "responses": {
      "201": {
        "schema": "InventoryOperationV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Location": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^/api/v2/[A-Za-z0-9._~!$&'()*+,;=:@/-]+$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "listPaymentsV2": {
    "operationId": "listPaymentsV2",
    "method": "GET",
    "path": "/payments",
    "parameters": [
      {
        "name": "page[after]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/CursorV2"
        },
        "$ref": "#/components/parameters/PageAfter"
      },
      {
        "name": "page[size]",
        "in": "query",
        "required": false,
        "schema": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 20
        },
        "$ref": "#/components/parameters/PageSize"
      },
      {
        "name": "filter[status]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/PaymentStatusV2"
        },
        "$ref": "#/components/parameters/PaymentStatusFilter"
      },
      {
        "name": "filter[paymentType]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/PaymentTypeV2"
        },
        "$ref": "#/components/parameters/PaymentTypeFilter"
      },
      {
        "name": "filter[orderId]",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/PaymentOrderFilter"
      },
      {
        "name": "sort",
        "in": "query",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/PaymentSortV2"
        },
        "$ref": "#/components/parameters/PaymentSort"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "PaymentPageV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    },
    "cursorBinding": {
      "version": 2,
      "operationId": "listPaymentsV2",
      "resource": "PAYMENT",
      "fields": [
        "version",
        "operationId",
        "resource",
        "organizationId",
        "scopeFingerprint",
        "authzVersion",
        "sort",
        "normalizedFilters",
        "pageSize",
        "lastTuple"
      ],
      "defaultSort": "-updatedAt,-id",
      "filterAllowlist": [
        "status",
        "paymentType",
        "orderId"
      ],
      "tieBreaker": "id"
    }
  },
  "createPaymentV2": {
    "operationId": "createPaymentV2",
    "method": "POST",
    "path": "/payments",
    "requestSchema": "PaymentCreateRequestV2",
    "parameters": [
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdRequiredHeader"
      }
    ],
    "responses": {
      "201": {
        "schema": "PaymentDetailV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Location": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^/api/v2/[A-Za-z0-9._~!$&'()*+,;=:@/-]+$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    },
    "locationTemplate": "/api/v2/payments/{id}"
  },
  "getPaymentV2": {
    "operationId": "getPaymentV2",
    "method": "GET",
    "path": "/payments/{paymentId}",
    "parameters": [
      {
        "name": "paymentId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/PaymentId"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": false,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "PaymentDetailV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "Problem503",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      }
    }
  },
  "attachPaymentProofV2": {
    "operationId": "attachPaymentProofV2",
    "method": "POST",
    "path": "/payments/{paymentId}/proofs",
    "requestSchema": "PaymentProofCreateRequestV2",
    "parameters": [
      {
        "name": "paymentId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/PaymentId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdRequiredHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "PaymentDetailV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^/api/v2/payments/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "submitPaymentReviewV2": {
    "operationId": "submitPaymentReviewV2",
    "method": "POST",
    "path": "/payments/{paymentId}/submit-review",
    "requestSchema": "PaymentSubmitReviewRequestV2",
    "parameters": [
      {
        "name": "paymentId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/PaymentId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdRequiredHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "PaymentDetailV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^/api/v2/payments/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "reviewPaymentV2": {
    "operationId": "reviewPaymentV2",
    "method": "POST",
    "path": "/payments/{paymentId}/review",
    "requestSchema": "PaymentReviewRequestV2",
    "parameters": [
      {
        "name": "paymentId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/PaymentId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdRequiredHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "PaymentDetailV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^/api/v2/payments/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  },
  "reversePaymentV2": {
    "operationId": "reversePaymentV2",
    "method": "POST",
    "path": "/payments/{paymentId}/reverse",
    "requestSchema": "PaymentReverseRequestV2",
    "parameters": [
      {
        "name": "paymentId",
        "in": "path",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/PaymentId"
      },
      {
        "name": "X-CSRF-Token",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 16,
          "maxLength": 512
        },
        "$ref": "#/components/parameters/CsrfHeader"
      },
      {
        "name": "Idempotency-Key",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "pattern": "^[\\x21-\\x7E]+$"
        },
        "$ref": "#/components/parameters/IdempotencyHeader"
      },
      {
        "name": "If-Match",
        "in": "header",
        "required": true,
        "schema": {
          "type": "string",
          "pattern": "^\"v[1-9][0-9]*\"$"
        },
        "$ref": "#/components/parameters/IfMatchHeader"
      },
      {
        "name": "X-Request-ID",
        "in": "header",
        "required": true,
        "schema": {
          "$ref": "#/components/schemas/Uuid"
        },
        "$ref": "#/components/parameters/RequestIdRequiredHeader"
      }
    ],
    "responses": {
      "200": {
        "schema": "PaymentDetailV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "ETag": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^\"v[1-9][0-9]*\"$"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^/api/v2/payments/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "202": {
        "schema": "CommandStatusInProgressV2",
        "contentType": "application/json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "400": {
        "schema": "Problem400",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "401": {
        "schema": "Problem401",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "403": {
        "schema": "Problem403",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "404": {
        "schema": "Problem404",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "409": {
        "schema": "Problem409",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "428": {
        "schema": "Problem428",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "429": {
        "schema": "Problem429",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "500": {
        "schema": "Problem500",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Idempotent-Replay": {
            "required": false,
            "schema": {
              "type": "string",
              "enum": [
                "true"
              ]
            }
          }
        }
      },
      "502": {
        "schema": "Problem502",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          }
        }
      },
      "503": {
        "schema": "MutationRecovery503ProblemV2",
        "contentType": "application/problem+json",
        "headers": {
          "X-Request-ID": {
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/Uuid"
            }
          },
          "Cache-Control": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "no-store"
            }
          },
          "Retry-After": {
            "required": true,
            "schema": {
              "type": "string",
              "pattern": "^[1-9][0-9]*$"
            }
          },
          "Content-Location": {
            "required": true,
            "schema": {
              "type": "string",
              "const": "/api/v2/commands/status"
            }
          }
        }
      }
    }
  }
};
export class GeneratedV2Client {
  constructor(options = {}) { this.baseUrl = (options.baseUrl ?? '/api/v2').replace(/\/$/, ''); this.fetchImpl = options.fetch ?? globalThis.fetch.bind(globalThis); this.validator = options.validator; }
  async call(operationId, input = {}) {
    const operation = operations[operationId];
    if (operation === undefined) throw new Error('Unknown operation ' + operationId);
    validateOperationInput(operation, input, this.validator);
    const path = operation.path.replace(/\{([^}]+)\}/g, (_match, name) => encodeURIComponent(input.pathParams?.[name] ?? (() => { throw new Error('Missing path parameter: ' + name); })()));
    const absolute = /^https?:\/\//i.test(this.baseUrl);
    const url = absolute ? new URL(this.baseUrl + path) : new URL(this.baseUrl + path, 'http://v2-contract.invalid');
    for (const [key, value] of Object.entries(input.query ?? {})) if (value !== undefined) { if (Array.isArray(value)) for (const item of value) url.searchParams.append(key, String(item)); else url.searchParams.set(key, String(value)); }
    const headers = new Headers({ Accept: 'application/json', ...(input.headers ?? {}) });
    if (input.body !== undefined && !headers.has('content-type')) headers.set('content-type', 'application/json');
    const response = await this.fetchImpl(absolute ? url.toString() : url.pathname + url.search, { method: operation.method, credentials: 'include', headers, ...(input.body === undefined ? {} : { body: JSON.stringify(input.body) }) });
    const contract = operation.responses[String(response.status)];
    if (contract === undefined) throw new Error('Undeclared HTTP status ' + response.status);
    const payload = await response.text().then((text) => text.length === 0 ? undefined : JSON.parse(text));
    const responseHeaders = {}; for (const [name, header] of Object.entries(contract.headers ?? {})) { const value = response.headers.get(name); if (value === null && header.required) throw new Error('Missing required response header ' + name); if (value !== null && header.schema !== undefined && !this.validator.validateSchema(header.schema, value)) throw new Error('Invalid response header ' + name); if (value !== null) responseHeaders[name] = value; }
    for (const name of ['X-Request-ID', 'ETag', 'Location', 'Content-Location', 'Cache-Control', 'Retry-After', 'Idempotent-Replay']) if (!(name in (contract.headers ?? {})) && response.headers.get(name) !== null) throw new Error('Forbidden response header ' + name);
    validateResponseSemantics(operation, response.status, payload, responseHeaders, input);
    if (contract.schema !== undefined && !this.validator.validate(contract.schema, payload)) throw new Error('Invalid response schema ' + contract.schema); if (contract.schema === 'OrderV2') validateOrderState(payload); if (contract.schema === 'OrderPage') for (const item of payload.data ?? []) validateOrderState(item);
    if (!response.ok) { const error = new Error('API request failed.'); error.status = response.status; error.problem = payload; error.headers = responseHeaders; throw error; }
    return { status: response.status, data: payload, headers: responseHeaders };
  }
}
function findHeader(headers, name) { const key = Object.keys(headers ?? {}).find((candidate) => candidate.toLowerCase() === name.toLowerCase()); return key === undefined ? undefined : headers?.[key]; }
function validateOperationInput(operation, input, validator) {
  if (validator === undefined) throw new Error('A runtime validator is required before sending a request.');
  const containers = { path: input.pathParams, query: input.query, header: input.headers };
  const declaredHeaders = new Set((operation.parameters ?? []).filter((parameter) => parameter.in === 'header').map((parameter) => parameter.name.toLowerCase()));
  for (const parameter of operation.parameters ?? []) { const value = parameter.in === 'header' ? findHeader(containers.header, parameter.name) : containers[parameter.in]?.[parameter.name]; if (value === undefined) { if (parameter.required) throw new Error('Missing required ' + parameter.in + ' parameter: ' + parameter.name); continue; } if (parameter.in === 'header' && typeof value !== 'string') throw new Error('Invalid header: ' + parameter.name); if (parameter.schema !== undefined && !validator.validateSchema(parameter.schema, value)) throw new Error('Invalid ' + parameter.in + ' parameter: ' + parameter.name); }
  for (const name of Object.keys(containers.header ?? {})) if (!declaredHeaders.has(name.toLowerCase())) throw new Error('Unknown header: ' + name);
  if (operation.requestSchema !== undefined) { if (!Object.hasOwn(input, 'body') || !validator.validate(operation.requestSchema, input.body)) throw new Error('Invalid ' + operation.requestSchema + ' request body.'); } else if (Object.hasOwn(input, 'body')) throw new Error('Operation does not accept a request body.');
  validateSemanticInput(operation, input);
}
function validateSemanticInput(operation, input) { const query = input.query; if (query !== undefined) { const declared = new Map((operation.parameters ?? []).filter((parameter) => parameter.in === 'query').map((parameter) => [parameter.name, parameter])); for (const [key, value] of Object.entries(query)) { const parameter = declared.get(key); if (parameter === undefined || (Array.isArray(value) && parameter.schema?.type !== 'array')) throw new Error('Invalid or duplicate query parameter: ' + key); } } if (operation.cursorBinding && query?.['page[after]'] !== undefined) validateCursorBinding(operation, query); const body = input.body; if (operation.operationId === 'updateOrderV2' && body?.lines !== undefined) { const ids = new Set(); const images = new Set(); for (const line of body.lines) { if (line.lineId !== null && ids.has(String(line.lineId))) throw new Error('Duplicate replacement lineId'); if (line.lineId !== null) ids.add(String(line.lineId)); if (line.imageFileId !== null && images.has(String(line.imageFileId))) throw new Error('An image file cannot be reused by multiple lines'); if (line.imageFileId !== null) images.add(String(line.imageFileId)); } } }
function validateCursorBinding(operation, query) { const raw = String(query['page[after]']); if (!/^v2\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(raw)) throw new Error('Invalid opaque cursor'); }
function canonicalFilters(query) { return JSON.stringify(Object.fromEntries(Object.entries(query).filter(([key]) => key.startsWith('filter[')).sort(([a], [b]) => a.localeCompare(b)))); }
function nextOrderStage(stage) { return { INITIAL_CONTACT: 'QUOTING', QUOTING: 'QUOTE_FOLLOW_UP', QUOTE_FOLLOW_UP: 'DEPOSIT_PENDING', DEPOSIT_PENDING: 'DEPOSIT_CONFIRMED', DEPOSIT_CONFIRMED: 'FULFILLMENT', FULFILLMENT: 'FOB_COMPLETED', FOB_COMPLETED: 'CLOSED' }[stage]; }
function validateOrderState(payload) {
  const order = payload ?? {}; const caps = order.capabilities ?? []; const transitions = order.allowedTransitions ?? [];
  const terminal = order.status === 'FULFILLED' || order.status === 'CANCELLED' || order.stage === 'CLOSED';
  if (terminal) { if (caps.length !== 0 || transitions.length !== 0) throw new Error('terminal order state must expose empty capabilities and allowedTransitions'); }
  else {
    const canUpdate = order.status === 'DRAFT' && ['INITIAL_CONTACT', 'QUOTING', 'QUOTE_FOLLOW_UP'].includes(order.stage);
    const canTransition = nextOrderStage(order.stage) !== undefined;
    const allowedCaps = new Set([...(canUpdate ? ['order.update'] : []), ...(canTransition ? ['order.transition'] : [])]);
    if (caps.length !== new Set(caps).size || caps.some((cap) => !allowedCaps.has(cap))) throw new Error('order capabilities do not match independent permission projection');
    if (caps.includes('order.update') && !canUpdate) throw new Error('order.update is not allowed for this status/stage');
    if (caps.includes('order.transition') && !canTransition) throw new Error('order.transition is not allowed for this stage');
    const expectedTransitions = caps.includes('order.transition') ? [{ action: 'ADVANCE', toStage: nextOrderStage(order.stage) }, { action: 'CANCEL' }] : [];
    if (JSON.stringify(transitions) !== JSON.stringify(expectedTransitions)) throw new Error('allowedTransitions do not match independent transition capability');
  }
  validateOrderLines(order);
}
function validateOrderLines(order) {
  for (const value of order.lines ?? []) {
    if (value.itemKind === 'STANDARD') {
      if (value.priceSnapshot?.sourceKind !== 'CATALOG_POLICY') throw new Error('STANDARD line must use CATALOG_POLICY price snapshot');
      const sameCurrency = value.priceSnapshot?.sourceCurrency === order.currency;
      if (sameCurrency) { if (value.fxSnapshot !== null) throw new Error('STANDARD same-currency snapshot must not carry FX'); }
      else if (value.fxSnapshot === null || value.fxSnapshot === undefined || value.fxSnapshot.baseCurrency !== value.priceSnapshot?.sourceCurrency || value.fxSnapshot.quoteCurrency !== order.currency) throw new Error('STANDARD FX currency mismatch');
    } else if (value.itemKind === 'NON_STANDARD' && (value.priceSnapshot?.sourceKind !== 'MANUAL_QUOTE' || value.priceSnapshot.sourceCurrency !== order.currency || value.fxSnapshot !== null)) throw new Error('NON_STANDARD snapshot semantics are invalid');
  }
}
function validateReservationCommandResponse(operationId, payload, input) {
  const result = payload ?? {}; const expectedType = operationId === 'releaseInventoryReservationV2' ? 'RELEASE' : 'ISSUE';
  if (result.operation?.operationType !== expectedType) throw new Error('reservation command operation type must match invoked operation');
  if (result.reservation?.id !== input.pathParams?.reservationId) throw new Error('reservation command result reservation id must match path parameter');
  const requestLines = input.body?.lines ?? []; const operationLines = result.operation?.lines ?? []; const key = (line) => String(line.reservationLineId) + '|' + String(line.quantity);
  if (requestLines.map(key).sort().join(',') !== operationLines.map(key).sort().join(',')) throw new Error('reservation command operation lines must match request lines');
}
function validateResponseSemantics(operation, status, payload, headers, input) {
  const state = payload?.state; const retry = headers['Retry-After']; const replay = headers['Idempotent-Replay']; const declaredReplay = operation.responses?.[String(status)]?.headers?.['Idempotent-Replay'] !== undefined;
  if (status >= 400 && payload?.status !== status) throw new Error('Problem status must match HTTP status');
  if (status >= 400 && payload?.requestId !== headers['X-Request-ID']) throw new Error('Problem requestId must match X-Request-ID');
  if (replay !== undefined && replay !== 'true') throw new Error('Idempotent-Replay must be true'); if (replay !== undefined && !declaredReplay) throw new Error('Idempotent-Replay is forbidden for this response'); if (replay !== undefined && (status === 502 || status === 503 || (status === 500 && payload?.retryable === true))) throw new Error('recoverable problem cannot be replayed'); if ([429, 500, 502, 503].includes(status) && headers['Cache-Control'] !== 'no-store') throw new Error('Problem response requires Cache-Control no-store');
  if (status === 200 && operation.operationId === 'getCommandStatusV2') { const commandOperation = findHeader(input?.headers, 'X-Command-Operation'); if (commandOperation !== undefined && payload?.operationId !== commandOperation) throw new Error('CommandStatus operationId must match X-Command-Operation'); if ((state === 'IN_PROGRESS' || state === 'RECOVERY_REQUIRED') && retry === undefined) throw new Error(state + ' command status requires Retry-After'); if (state !== 'IN_PROGRESS' && state !== 'RECOVERY_REQUIRED' && retry !== undefined) throw new Error('terminal command status forbids Retry-After'); if (headers['Content-Location'] !== '/api/v2/commands/status') throw new Error('command status Content-Location must be canonical'); }
  if (['releaseInventoryReservationV2', 'issueInventoryReservationV2', 'createSimpleInventoryObservationV2', 'createInitialReceiptV2', 'createInventoryReceiptV2', 'createInventoryAdjustmentV2', 'reverseInventoryOperationV2', 'createPaymentV2', 'attachPaymentProofV2', 'submitPaymentReviewV2', 'reviewPaymentV2', 'reversePaymentV2'].includes(operation.operationId) && (status === 202 || status === 503)) { const observedOperationId = status === 503 ? payload?.meta?.operationId : payload?.operationId; if (observedOperationId !== operation.operationId) throw new Error('Command response operationId must match invoked operation'); }
  if (status === 202 && operation.operationId !== 'getCommandStatusV2' && retry === undefined) throw new Error('202 command response requires Retry-After'); for (const name of ['Location', 'Content-Location']) { const value = headers[name]; if (value !== undefined && (!/^\/api\/v2\//.test(value) || /[?#]/.test(value))) throw new Error('Invalid canonical href header ' + name); } if (status === 202 && headers['Content-Location'] !== '/api/v2/commands/status') throw new Error('202 Content-Location must be the command status resource');
  if (status === 201 && operation.operationId.startsWith('create')) { const collection = { createProductV2: 'products', createSkuV2: 'skus', createOrderV2: 'orders' }[operation.operationId]; const expected = operation.locationTemplate !== undefined ? operation.locationTemplate.replace('{id}', String(payload?.id ?? '')) : collection === undefined ? undefined : '/api/v2/' + collection + '/' + payload?.id; if (expected === undefined || typeof payload?.id !== 'string' || headers.Location !== expected) throw new Error('201 Location must identify this operation collection and body id'); }
  if (status === 200 && ['releaseInventoryReservationV2', 'issueInventoryReservationV2'].includes(operation.operationId) && (headers.Location !== undefined || headers['Content-Location'] !== undefined)) throw new Error('reservation command 200 forbids Location and Content-Location'); if (status === 200 && ['releaseInventoryReservationV2', 'issueInventoryReservationV2'].includes(operation.operationId)) validateReservationCommandResponse(operation.operationId, payload, input); if (status === 200 && ['attachPaymentProofV2', 'submitPaymentReviewV2', 'reviewPaymentV2', 'reversePaymentV2'].includes(operation.operationId)) { if (typeof payload?.id !== 'string' || headers['Content-Location'] !== '/api/v2/payments/' + payload.id) throw new Error('payment command Content-Location must identify the payment'); }
}
