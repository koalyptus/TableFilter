module.exports = function (grunt) {
    var pkg = grunt.file.readJSON('package.json');

    grunt.initConfig({

        copy: {
            dist: {
                src: [
                    '**',
                    '!**/*.styl',
                    '!**/extensions/**',
                    '!**/mixins/**'
                ],
                cwd: 'static/style',
                dest: 'dist/tablefilter/style',
                expand: true
            },
            templates: {
                src: ['**'],
                cwd: 'static/templates',
                dest: 'demos',
                expand: true
            },
            assets: {
                src: ['**'],
                cwd: 'static/demos-assets',
                dest: 'demos/assets',
                expand: true
            },
            starter: {
                src: ['demos/starter.html'],
                dest: 'dist/starter.html'
            }
        },

        'string-replace': {
            demos: {
                files: { 'demos/': 'demos/*.html' },
                options: {
                    replacements: [
                        {
                            pattern: /{NAME}/ig,
                            replacement: pkg.name
                        }, {
                            pattern: /{VERSION}/ig,
                            replacement: pkg.version
                        }, {
                            pattern: /{YEAR}/ig,
                            replacement: String(new Date().getFullYear())
                        }, {
                            pattern: /{EZEDITTABLE_LINK}/ig,
                            replacement: '<a href="http://edittable.free.fr/' +
                            'zip.php?f=ezEditTable.zip&amp;p=1"' +
                            'target="_blank" title="ezEditTable is a ' +
                            'javascript code aimed at enhancing regular ' +
                            'HTML tables by adding features such as ' +
                            'inline editing components, advanced ' +
                            'selection and keyboard navigation ' +
                            '- Developed by ' + pkg.author.name + '">' +
                            'ezEditTable</a>'
                        }, {
                            pattern: /<!-- @import (.*?) -->/ig,
                            replacement: function (match, p1) {
                                return grunt.file.read('static/' + p1);
                            }
                        }
                    ]
                }
            }
        },

        clean: ['demos/starter.html'],

        watch: {
            app: {
                files: ['src/**/*', 'static/style/**/*'],
                tasks: ['dev'],
                options: {
                    spawn: false
                }
            },
            templates: {
                files: ['static/templates/**/*', 'static/partials/**/*'],
                tasks: ['build-demos'],
                options: {
                    spawn: false
                }
            }
        },

        // temporary shell commands while decommissioning grunt
        shell: {
            eslint: {
                command: 'npm run lint'
            },
            esdoc: {
                command: 'npm run esdoc'
            },
            build: {
                command: 'npm run build'
            },
            dev: {
                command: 'npm run dev'
            },
            test: {
                command: 'npm run build:test'
            },
            'build-css': {
                command: 'npm run build:css'
            }
        }
    });

    grunt.loadNpmTasks('grunt-contrib-copy');
    grunt.loadNpmTasks('grunt-contrib-clean');
    grunt.loadNpmTasks('grunt-contrib-watch');
    grunt.loadNpmTasks('grunt-string-replace');
    grunt.loadNpmTasks('grunt-shell');

    grunt.registerTask('eslint', ['shell:eslint']);
    grunt.registerTask('esdoc', ['shell:esdoc']);

    grunt.registerTask('default', ['build', 'build-demos']);

    // Dev dev/build/watch cycle
    grunt.registerTask('dev',
        ['eslint', 'shell:dev', 'copy:dist', 'shell:build-css', 'watch:app']);

    // Production build
    grunt.registerTask('build',
        ['eslint', 'shell:build', 'copy:dist', 'shell:build-css']);

    // Build demos
    grunt.registerTask('dev-demos', ['build-demos', 'watch:templates']);
    grunt.registerTask('build-demos', ['copy:templates', 'copy:assets',
        'string-replace:demos', 'copy:starter', 'clean']);

    // Build tests
    grunt.registerTask('build-test',
        ['eslint', 'shell:test', 'copy:dist', 'shell:build-css']);

    // Build all for deployment from travis
    grunt.registerTask('build-all', 'Prepare for deployment', [
        'build', 'build-demos', 'esdoc'
    ]);
};
